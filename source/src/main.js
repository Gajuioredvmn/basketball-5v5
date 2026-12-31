import {fmtClock, possessionClock, periodHorn, arenaPlay, possessionCue} from './arena-clock.js';
import {timing,meterRange,planShot,curveScoop,hoopImpact,through,newFlight,SHOT_STEP,shotFinish} from './shot-flight.js';
import {kitGap,uniformStep,withdrawArm,spaceRebounds} from './court-contact.js';
import {courtRatio,nextScale,nextLevel,skipRefresh} from './display.js';
import {absorbContact,braceLeg} from './body-motion.js';
import {celebration, nextCelebration, trademark, signAt, POSE_COUNT} from './expression-motion.js';
import * as THREE from 'three';
import { Net } from './net.js';
import { HX, HZ, RIM_H, RIM_R, RIM_MID, BALL_R, BASKET_X, BOARD_X, BOARD_BOTTOM, BOARD_W, BOARD_H, THREE_R, THREE_SIDE, KEY_HALF, FT_X, CIRCLE_R, RA_R, G, TEAM_INFO, POS_NAMES, PALETTE } from './const.js';
import { lerp, smooth, wrap, damp, B as BN, qmul, qaxis } from './skel.js';
import { MoDB } from './mocap.js';
import { buildSets } from './animator.js';
import { pushOut, depth, TORSO_, LEGS_ } from './shape.js';
import { Actor } from './actor.js';
import { loadChar, charMaterial } from './chars.js';
import { BOOK, TUNE, IBOOK } from './playbook.js';
import * as linkPose from './link-pose.js';
import { Hair } from './hair.js';
import { makeHeadset, headDims } from './suit.js';
import { Face, EX } from './face.js';
import { tailor, trimBody } from './tailor.js';
import { bagOf, MOVE_NAME } from './moves-bag.js';
import { ATTR, ARCH, ROSTER, CLUBS, HEIGHT, HAIRDO, TATTOO, HOBBY, topRatings, numberTexture } from './roster.js';
import { buildStage, STAGE_FILES } from './stage.js';
import { Ink } from './ink.js';
import { initAudio, sfx, setMuted, loadSounds, audioSleep } from './audio.js';

const params = new URLSearchParams(document.getElementById('filmroom') ? 'manual&norender&fast&botinput&seed=7' : location.search);
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1 || params.has('ios');   // ?ios：在電腦上走 iPhone 那條路
const store = { get(k, d) { try { const v = localStorage.getItem('bb5v5.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('bb5v5.' + k, JSON.stringify(v)); } catch (e) { } } };
const SET = Object.assign({ voice: true, caster: 'R', size: 1, lefty: false, vib: true, view: 'broadcast', quality: 'high', pos: {} }, store.get('settings', {}));
function buzz(ms) { if (LINK.host && LINK.inSeat) { linkSend({ k: 'bz', v: ms }, LINK.inSeat); return; } if (SET.vib && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) { } }
const AUTO = params.has('auto'), MANUAL = params.has('manual'), NORENDER = params.has('norender');
const $ = id => document.getElementById(id);
const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hyp = (x,y,z=0)=>Math.sqrt(x*x+y*y+z*z), pick = a => a[(Math.random() * a.length) | 0], V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const D2R = Math.PI / 180;

// ================= 載入（進度條） =================
const LOAD = { done: 0, total: 1, t0: performance.now() };
async function get(url, img) {
  let r; for (let k = 0; k < 3; k++) { try { r = await fetch('assets/' + url + (__VER__[url] ? '?v=' + __VER__[url] : '')); if (r.ok) break; } catch (e) { r = null; } await new Promise(q => setTimeout(q, 400 * (k + 1))); }
  if (!r || !r.ok) throw new Error('讀取失敗：' + url);
  const b = img ? await r.blob() : await r.arrayBuffer(); LOAD.done++; progress(); return img ? get.bitmap(b) : b;
}
get.bitmap = async (b, size) => {   // size：縮成這個邊長再上傳，省顯示卡記憶體
  if (window.createImageBitmap) try { return await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none', ...(size ? { resizeWidth: size, resizeHeight: size, resizeQuality: 'high' } : {}) }); } catch (e) { try { return await createImageBitmap(b); } catch (e2) { } }
  return await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(b); });
};
function progress() { const p = Math.min(100, Math.round(LOAD.done / LOAD.total * 100)), el = $('ldbar'); if (el) el.style.width = p + '%'; const t = $('ldtxt'); if (t) t.textContent = `載入中 ${p}%`; }

// ================= 渲染 =================
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: IOS ? 'default' : 'high-performance' });   // iPhone 上「高效能」加反鋸齒會讓有骨架的模型慢好幾倍（WebKit 276959）
const PR = () => courtRatio(SET.quality,window.devicePixelRatio,innerWidth,innerHeight,matchMedia('(pointer: coarse)').matches,IOS);
renderer.setPixelRatio(params.has('pr') ? +params.get('pr') : PR());
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = SET.quality !== 'low'; renderer.shadowMap.type = THREE.PCFShadowMap;
$('game').appendChild(renderer.domElement); renderer.domElement.addEventListener('webglcontextrestored', () => location.reload()); // 手機切到背景太久顯示卡會清空，回來就重新載入
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 2, 0.1, 160);
let stage = null, db = null, sets = null; const CH = {}, HAIRF = {}, TATF = {};   // HAIRF：髮型檔
const ball = { pos: V3(0, BALL_R, 0), vel: V3(), state: 'dead', holder: null, lastTeam: 0, shot: null, pass: null, prevY: 0, rimT: 0, boardT: 0, rimTouched: false, missed: false };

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
    this.triT = undefined;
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
const jerseyOf = p => { const c = PALETTE[S.colors[p.team]]; return { pri: new THREE.Color(c.color), trim: new THREE.Color(c.trim), num: c.num, edge: c.trim === c.num ? c.dark : c.trim }; };
function attach(p) {
  const c = CH[p.model]; if (!c || p.A) return; const j = jerseyOf(p); p.numTex = numberTexture(null, CLUBS[p.club].city, p.en, p.num, j.num, j.edge);
  const m = charMaterial(c, { pri: 0xffffff, trim: 0xffffff, num: p.numTex, tat: TATF[p.uid] }); m.userData.u.uPri.value.copy(j.pri); m.userData.u.uTrim.value.copy(j.trim); m.envMapIntensity = 1; p.fc = FACEOF[p.uid]; p.face = new Face(m, p.num);
  p.A = new Actor(db, c, m, sets, p.uid % 100 + p.club * 50); p.A.body.group.visible = false; scene.add(p.A.body.group); if (p.lefty) p.A.hand = 0; p.A.ev = (k, a, b) => ballEvent(p, k, a, b); if (HAIRDO[p.uid] && HAIRF[HAIRDO[p.uid].style]) p.hair = new Hair(HAIRF[HAIRDO[p.uid].style], c, p.A.body, HAIRDO[p.uid]); p.reach = c.jp[BN.LArm * 3 + 1] + p.A.aA + p.A.aB + .10 * p.A.k + .06; p.A.an.place(p.pos.x, p.pos.z, p.facing);
  p.face.reaction = p.A.an.reaction = new PlayerReaction(p.uid, p.fc?.[0]);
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


// ================= HUD / 播報 =================
// 只有「說出來的話」才有字幕，顯示在畫面最下方；其他文字一律不出現在比賽畫面上
const VOICE = { v: null, busy: false };
function pickVoice() { try { const vs = speechSynthesis.getVoices(); VOICE.v = vs.find(v => /zh[-_]TW/i.test(v.lang)) || vs.find(v => /zh[-_](HK|Hant)/i.test(v.lang)) || vs.find(v => /^zh/i.test(v.lang)) || null; } catch (e) { } }
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
function speakText(t) { return t.replace(/#(\d+)\s*(PG|SG|SF|PF|C)?/g, '$1號').replace(/（第 (\d+) 犯）/g, '，第 $1 次犯規').replace(/2\+1/g, '二加一').replace(/24 秒/g, '二十四秒').replace(/[　]+/g, '，'); }
let muted = false;
function say(text) { // 介面類的提示：只出字幕
  (window.__log = window.__log || []).push(`${S.gameT.toFixed(1)} ${text}`); if ($('title').classList.contains('show')) return; const t = speakText(text); subtitle(null, t, Math.max(1.8, t.length * 0.23));
}
function robot(t) { // 語音檔完全載不到時的備用：手機內建語音
  if (!SET.voice || muted || !('speechSynthesis' in window)) return;
  try { if (VOICE.busy) speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'zh-TW'; if (VOICE.v) u.voice = VOICE.v; u.rate = 1.12; u.pitch = 1.05; u.volume = 1; u.onend = u.onerror = () => { VOICE.busy = false; }; VOICE.busy = true; speechSynthesis.speak(u); } catch (e) { }
}
const msg = text => say(text);
const QNAME = q => q <= 4 ? ['第一節', '第二節', '第三節', '第四節'][q - 1] : (q === 5 ? '延長賽' : '延長賽 ' + (q - 4));
const setTxt = (id, v) => { const e = $(id); if (e._v !== v) { e._v = v; e.textContent = v; } };
// 按鍵先顯示按下去的動作，收球後以真正選定的片段為準。
const dunkTag={backOne:'反扣',backTwo:'倒扣',tom:'戰斧',sideTom:'側扣',twoTom:'戰斧',reach:'單扣',clutch:'拉桿',power:'暴扣',windmill:'風車',spin:'360'};
function shotLabel(p) {
  const finish=p.dunk?.form || (p.appr && p.dkpick?.form);
  if (p.action==='dunk' || (p.appr && p.dkpick)) return dunkTag[finish] || '灌籃';
  if (p.queue?.power) return '灌籃';
  if (p.action==='layup' || (p.appr && p.lupick) || p.queue?.drive) return '拉桿';
  if (p.action==='shoot') return p.fade ? '後仰' : p.act?.pullUp ? '急停' : '投籃';
  const read=p.queue?.shot ? p.queue.read : shotRead(p);
  if (read==='fade') return '後仰';
  if (read==='float') return '高拋';
  if (read==='pull') return '急停';
  if (read==='two' || read==='tom') return hasDunkReach(p) && rimWall(p) <= postering(p) ? '灌籃' : '上籃';
  if (!p.post && distB(p)<5.7 && p.vel.dot(toRim(p))>Math.max(1.6,speedOf(p)*.62)) return '上籃';
  return '投籃';
}
function footLabel(p) {
  if (p.action==='layup' || (p.appr && p.lupick) || p.queue?.drive) return '拉桿';
  if (p.post) return '腳步';
  if (inp.mag>=.3) return inp.sprintHeld ? '衝刺' : '招式';
  if (!p.drib && p.usedDrib && S.phase==='live') return '假傳';
  if (S.fc && inp.stillStart===p && inp.dashT>.12) {
    if (distB(p)<4.6) return '背打';
    if (!p.drib && S.phase==='live') return '試探';
  }
  return '胯下';
}
function updateScoreMoment(){
  const card=rally.moment,el=$('scoreMoment');
  const waiting=S.pendingEnd && S.phase==='live' && ball.state==='shot' && !ball.missed;
  const status=$('lastShot');
  if(status.hidden===!!waiting)status.hidden=!waiting;
  if(waiting || !card || S.gameT>=card.until || S.quarter!==rally.quarter ||
     !['live','dead','inbound','ft'].includes(S.phase)){
    if(!el.hidden)el.hidden=true;
    return;
  }
  if(el._card!==card){
    el._card=card;
    el.classList.toggle('clutch',card.clutch);
    if(card.clutch && !matchMedia('(prefers-reduced-motion: reduce)').matches){
      // Emphasise only the credited side. Do not count through intermediate
      // scores or delay the clock, possession arrow or point total.
      $('s'+card.team).animate?.([
        {color:'#fff4b5',backgroundColor:'#613c04',offset:0},
        {color:'#fff4b5',backgroundColor:'#563903',offset:.35},
        {color:'#fff',backgroundColor:'rgba(0,0,0,.28)'}
      ],{duration:670,easing:'ease-out'});
    }
    el.style.setProperty('--team','var(--c'+card.team+')');
    setTxt('momentTeam',TEAM_INFO[card.team].name);
    setTxt('momentPlayer',card.clutch && card.scorer || '');
    setTxt('momentPlay',card.label);
    setTxt('momentPoints','+'+card.points);
  }
  if(el.hidden)el.hidden=false;
  const left=card.until-S.gameT;
  el.style.opacity=left<.26?smooth(0,.26,left):1;
}
// The HUD normally polls at 80 ms. Publish the clocks and score
// before drawing the court, including the first frame after a horn.
// Clock textures and DOM writes only change when a digit or cue changes.
const lastBoard={};
function syncBoard(clock) {
  const live=S.phase==='live', game=S.mode==='game'||S.mode==='series';
  const final=game && S.clock<=5 && (live || S.phase==='dead' || S.phase==='inbound');
  const timed=game && !S.pendingEnd && (live || S.phase==='inbound') && S.shotClock<S.clock;
  const shotText=timed?possessionClock(S.shotClock):'';
  const urgent=timed && S.shotClock<=5;
  const lamp=game && S.clock<=0?2:timed && S.shotClock<=0?1:0;
  const cue=possessionCue(S,ball,timed);
  const d=lastBoard;
  if(d.stage===stage && d.clock===clock && d.limit===shotText && d.cue===cue &&
     d.lamp===lamp && d.final===final && d.urgent===urgent && d.period===S.quarter &&
     d.home===S.score[0] && d.away===S.score[1])return d.label;
  d.stage=stage;d.clock=clock;d.limit=shotText;d.cue=cue;
  d.lamp=lamp;d.final=final;d.urgent=urgent;
  d.period=S.quarter;d.home=S.score[0];d.away=S.score[1];
  d.label=S.quarter<=4 ? ['1ST','2ND','3RD','4TH'][S.quarter-1] :
    'OT'+(S.quarter>5 ? S.quarter-4 : '');
  setTxt('s0',String(d.home));setTxt('s1',String(d.away));setTxt('qtr',d.label);
  setTxt('clk',clock); setTxt('sc',shotText); setTxt('stakes',cue);
  $('sc').classList.toggle('warn',urgent);
  const board=$('board');
  board.classList.toggle('pressure',!!cue);
  board.classList.toggle('period',final);
  board.classList.toggle('expired',final && !S.clock);
  board.classList.toggle('short',!final && urgent);
  // Five seconds remaining. Only animate the width of the relevant clock.
  if(final || urgent){
    const n=final?S.clock:S.shotClock;
    const tick=Math.max(0,Math.ceil(n*10));
    if(board._tick!==tick){
      board._tick=tick;board.style.setProperty('--remain',String(tick/50));
    }
  }
  if(stage)stage.setClock(shotText,clock,lamp);
  return d.label;
}
function updateHUD() {
  updateScoreMoment();
  syncBoard(fmtClock(S.clock));
  for (let t = 0; t < 2; t++) {
    const showRun=rally.team===t && rally.points>=5 && S.gameT<rally.until &&
      S.quarter===rally.quarter && (S.phase==='live'||S.phase==='inbound'||S.phase==='dead'||S.phase==='ft') &&
      !['practice','tutorial','three','dunk'].includes(S.mode);
    setTxt('run'+t,showRun?rally.points+'–0':'');
    setTxt('f' + t, '犯規 ' + Math.min(S.teamFouls[t], 9)); $('bn' + t).style.visibility = inPenalty(1-t) ? 'visible' : 'hidden';
    setTxt('to' + t, '●'.repeat(S.timeouts[t]) + '○'.repeat(7 - S.timeouts[t])); $('poss' + t).style.visibility = S.poss === t && S.phase !== 'title' ? 'visible' : 'hidden';
  }
  const mt = myTeam(), offense = ball.holder && ball.holder.team === mt && S.phase !== 'ft', ftUser = S.phase === 'ft' && S.ft && S.ft.shooter === ctrl && !AUTO;
  // 按鍵上只寫現在按下去會做什麼（兩三個字）
  const solo = ['three', 'dunk', 'practice', 'tutorial'].includes(S.mode) && S.phase !== 'title', mine = !!ctrl && ball.holder === ctrl, toB = ctrl ? hyp(ball.pos.x - ctrl.pos.x, ball.pos.z - ctrl.pos.z) : 9;
  const candidate=mine && !AUTO && !S.paused && !solo ? lobTarget(ctrl,inp.mag>.3?inp:null) : null;
  const call=$('callLob');
  call.hidden=!candidate;
  call.receiver=candidate;
  if(candidate){
    setTxt('callLob','空接 '+candidate.num+' 號');
  }
  const skills=mine && !AUTO && (S.phase==='practice' || S.phase==='live');
  const shot=skills ? shotLabel(ctrl) : '投籃';
  $('b1').classList.toggle('ready', skills && (ctrl.dunk || ctrl.appr && ctrl.dkpick || ['拉桿','後仰','灌籃'].includes(shot)));
  const jumpLabel=S.tip?.auto ? '代跳' : ctrl?.idx===4 ? '跳球' : '預備';
  const feed=ball.state==='pass' && ball.pass;
  const catchShot=LINK.guest ? LINK.catchShot : ctrl && (shotOnPass(ctrl) || expectCatch(feed,ctrl));
  setTxt('b1t', ftUser ? '罰球' : S.phase === 'tipoff' ? jumpLabel : catchShot ? '接投' : offense || solo ? shot : ball.holder ? '火鍋' : '籃板'); setTxt('b2t', offense || S.phase === 'inbound' && S.ib && S.ib.team === mt ? '傳球' : '抄球');
  setTxt('b3t', S.mode === 'dunk' && solo ? '換動作' : skills ? footLabel(ctrl) : mine ? '招式' : offense || solo ? '衝刺' : swapTo() ? '換人' : ball.holder && toB < 4 ? '貼防' : '衝刺');
  $('replayTag').style.display = S.phase === 'replay' ? 'block' : 'none';
  const clutch = S.mode !== 'three' && S.mode !== 'dunk' && S.quarter >= 4 && S.clock <= S.qlen / 4 && Math.abs(S.score[0] - S.score[1]) <= 5 && ['live', 'dead', 'inbound', 'ft'].includes(S.phase);
  if (clutch !== S.clutch) { S.clutch = clutch; sfx.setCrowd(clutch ? 0.17 : 0.09); if (clutch) cast(['clutch'], { pri: 3, ttl: 4, then: [SIDE(['kc'], 0.6)] }); }
  if (S.mode === 'three' || S.mode === 'dunk') updateContestHUD();
}

// 防守時快點一下球鞋鍵要換給誰：離球最近的隊友（自己就是最近的就不換）
function swapTo() { const mt = myTeam(); if (!ctrl || ball.holder && ball.holder.team === mt || S.phase === 'ft') return null; const d = p => hyp(p.pos.x - ball.pos.x, p.pos.z - ball.pos.z); let b = ctrl; for (const p of teams[mt]) if (d(p) + 0.45 < d(b) && !takenBy(p)) b = p; return b === ctrl ? null : b; }
// ================= 輸入 =================
// 三顆鍵，進攻防守同一個位置、同一種意思：
//  籃球（b1）＝跳起來：投籃、上籃、灌籃／蓋火鍋、搶籃板　　手掌（b2）＝用手：傳球／抄球
//  球鞋（b3）＝用腳：按住衝刺、快點一下做招式／按住貼著對手滑步防守、快點一下換到離球最近的人（b4Down＝「快點一下」這個事件）
const inp = { x: 0, z: 0, mag: 0, b1: false, b1Down: false, b1Up: false, b2Down: false, b3: false, b4Down: false, footHold: false, dashNew: false, dashD: false, dashU: false, dashT: 0, dashTail: 0, idleT: 0, sprintHeld: false };
$('lobReset').onclick=()=>{
  if(S.paused || CIN.p || S.phase==='replay')return;
  lobReady=false;
  clearInp();
  startLobBreak();
};
$('callLob').addEventListener('pointerdown',e=>{
  e.preventDefault();e.stopPropagation();
  if(!S.paused && e.currentTarget.receiver)inp.lob=e.currentTarget.receiver;
});
const clearEdges = i => { i.lob=null; i.passLob=i.footHold=false; i.b1Down = i.b1Up = i.b2Down = i.b4Down = i.dashNew = false; };
const clearInp = () => { clearEdges(inp); for (const h of humans) clearEdges(h.inp); };
const keys = {};
addEventListener('blur', () => { keys.KeyI = keys.KeyQ = false; });
function pressPass() {
  inp.b2Down = true;
  // Remember the chord even when both keys are released within one frame.
  inp.passLob = !!(inp.b3 || keys.ShiftLeft || keys.KeyL || inp.sprintHeld);
}
addEventListener('keydown', e => { if (e.repeat) return; keys[e.code] = true; if (e.code === 'KeyJ' || e.code === 'Space') { inp.b1 = true; inp.b1Down = true; } if (e.code === 'KeyK') pressPass(); if(e.code==='KeyO' && !S.paused)inp.lob=true; if (e.code === 'KeyL' || e.code === 'ShiftLeft') inp.dashD = true; if (e.code === 'KeyI' || e.code === 'KeyQ') inp.b4Down = true; if (e.code === 'Escape' || e.code === 'KeyP') togglePause(); });
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyL' || e.code === 'ShiftLeft') inp.dashU = true; if (e.code === 'KeyJ' || e.code === 'Space') { inp.b1 = false; inp.b1Up = true; } });
const joy = { id: null, cx: 0, cy: 0, dx: 0, dy: 0 }, pad = $('pad');
// 點場上的隊友：持球時直接傳給他；防守時改控制他。用「輕點」判斷，不會跟搖桿衝突
const taps = new Map();
function tapPlayer(cx, cy) {
  const mt = myTeam(), ibTap = S.phase === 'inbound' && S.ib && S.ib.team === mt && S.ib.step === 'wait' && !AUTO;
  if ((S.phase !== 'live' && !ibTap) || !ctrl || S.paused) return false;
  const rect = renderer.domElement.getBoundingClientRect(), v = V3(); let best = null, bd = 1e9;
  for (const t of teams[mt]) { if (ibTap ? t === S.ib.thrower : t === ctrl) continue; for (const hgt of [0.5, 1.1, 1.7]) { v.set(t.pos.x, hgt * t.scale + t.jy, t.pos.z).project(camera); if (v.z > 1) continue; const sx = rect.left + (v.x + 1) / 2 * rect.width, sy = rect.top + (1 - v.y) / 2 * rect.height, d = hyp(sx - cx, sy - cy); if (d < bd) { bd = d; best = t; } } }
  if (!best || bd > Math.max(48, rect.height * 0.12)) return false;
  if (LINK.guest) { linkSend({ k: 'tap', p: pid(best) }); buzz(12); return true; }
  return tapDo(best);
}
function tapDo(best) {
  const mt = myTeam(), ibTap = S.phase === 'inbound' && S.ib && S.ib.team === mt && S.ib.step === 'wait' && !AUTO; if (!best || best.team !== mt || !ctrl || S.paused || S.phase !== 'live' && !ibTap) return false;
  if(!best.onCourt || !teams[mt].includes(best))return false;
  if((ibTap || ball.holder===ctrl) && !passOption(best)){
    say('等隊友回場再傳');return false;
  }
  if (ibTap) { if (best === S.ib.thrower) return false; S.ib.tapTo = best; if (!(humans.length && isUser(best))) ctrl = best; buzz(15); return true; }
  if (ball.holder === ctrl) { if (canAct(ctrl)) { doPass(ctrl, best); buzz(15); } } else if ((!ball.holder || ball.holder.team !== mt) && !(humans.length && isUser(best))) { ctrl = best; buzz(10); } else return false; return true;
}
const tapEnd = e => { const t = taps.get(e.pointerId); taps.delete(e.pointerId); if (t && performance.now() - t.t < 280 && hyp(e.clientX - t.x, e.clientY - t.y) < 14) tapPlayer(e.clientX, e.clientY); };
const joyStart = e => {
  if (S.phase === 'replay' || S.phase === 'intro') { skipCinematic(); return; } if (document.body.classList.contains('edit')) return;
  if (e.target === pad) taps.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
  if (e.target !== pad || joy.id !== null || (SET.lefty ? e.clientX < innerWidth * 0.5 : e.clientX > innerWidth * 0.5)) return;
  joy.id = e.pointerId; joy.cx = e.clientX; joy.cy = e.clientY; joy.dx = joy.dy = 0; const base = $('joy'); base.style.left = (e.clientX - 60) + 'px'; base.style.top = (e.clientY - 60) + 'px'; base.classList.add('on'); $('knob').style.transform = 'translate(0px,0px)';
};
const joyMove = e => { if (e.pointerId !== joy.id) return; let dx = e.clientX - joy.cx, dy = e.clientY - joy.cy; const l = hyp(dx, dy), R = 55; if (l > R) { dx *= R / l; dy *= R / l; } joy.dx = dx / R; joy.dy = dy / R; $('knob').style.transform = `translate(${dx}px,${dy}px)`; };
const joyEnd = e => { if (e.pointerId !== joy.id) return; joy.id = null; joy.dx = joy.dy = 0; const jb = $('joy'); jb.classList.remove('on'); jb.style.left = ''; jb.style.top = ''; $('knob').style.transform = ''; };
// 按鍵可以「滑」：手指不用放開，從任何一顆鍵滑到任何一顆鍵就等於按下那顆鍵；從「球鞋」滑出去時加速會一直維持到放開。test/slidekeys.py 會把每一種組合都測一遍
const BTN = { b1: { down: () => { inp.b1 = true; inp.b1Down = true; }, up: () => { if (inp.b1) { inp.b1 = false; inp.b1Up = true; } } }, b2: { down: pressPass }, b3: { down: () => { inp.b3 = true; inp.dashD = true; }, up: () => { inp.dashU = true; } } };
const fingers = new Map(), pressBtn = id => { $(id).classList.add('pressed'); BTN[id].down(); }, releaseBtn = id => { $(id).classList.remove('pressed'); BTN[id].up && BTN[id].up(); }, syncSprint = () => { inp.b3 = [...fingers.values()].some(f => f.sprint); };
// 手指碰到哪顆鍵：用離鍵緣的距離算，滑到差一點點也算（slop 像素）；兩顆鍵中間的縫歸比較近的那顆，不會有滑過去沒反應的空隙
const fnow = () => globalThis.__fclk ?? performance.now();
function btnRects() { const L = []; for (const id of Object.keys(BTN)) { const r = $(id).getBoundingClientRect(); if (r.width > 4 && getComputedStyle($(id)).visibility !== 'hidden') L.push([id, r.x + r.width / 2, r.y + r.height / 2, r.width / 2]); } return L; }
function btnAt(R, x, y, cur, slop) { let best = null, bd = slop; for (const [id, cx, cy, r] of R) { let d = hyp(x - cx, y - cy) - r; if (id === cur) d += d > 0 ? 7 : -4; if (d < bd) { bd = d; best = id; } } return best; }
function fingerDown(e, id, R) { fingers.set(e.pointerId, { cur: id, sprint: id === 'b3', R, x: e.clientX, y: e.clientY, t: fnow(), v: 0, pend: null }); if (id) pressBtn(id); syncSprint(); }
const btnStart = (id, e) => { e.preventDefault(); if (S.phase === 'replay' || S.phase === 'intro') { skipCinematic(); return; } try { $(id).releasePointerCapture?.(e.pointerId); } catch (err) { } fingerDown(e, id, btnRects()); };
// 滑到新的鍵。先離開舊的：從投籃鍵直接滑到手掌＝改成傳球／抄球，不算「放開投籃」
function enterBtn(f, id) {
  f.pend = null; const old = f.cur; f.cur = id;
  if (old === 'b3') $('b3').classList.remove('pressed'); else if (old === 'b1' && id === 'b2') { $('b1').classList.remove('pressed'); inp.b1 = false; } else if (old) releaseBtn(old);
  if (id === 'b3') f.sprint = true; if (id) pressBtn(id); syncSprint();
}
// 籃球鍵夾在球鞋和手掌中間，拇指從球鞋滑到手掌常常會擦過它：滑進來的時候還在快速移動就先等一下，慢下來、停住才算按到；馬上又滑走的不算
function fingerSettle(f, now) {
  if (!f.pend) return; const w = now - f.pend, B = f.R.find(r => r[0] === 'b1'), d = B ? hyp(f.x - B[1], f.y - B[2]) / B[3] : 0;
  if (w > 120 || now - f.t > 45 || f.v < .25 || d < .62 && f.v < .9) enterBtn(f, 'b1');
}
function pollFingers() { const now = fnow(); for (const f of fingers.values()) fingerSettle(f, now); }
const fingerMove = e => {
  const f = fingers.get(e.pointerId); if (!f) return; const now = fnow(), dt = now - f.t, l = hyp(e.clientX - f.x, e.clientY - f.y); if (l < .5) return;
  f.v = dt > 60 ? l / dt : lerp(f.v, l / Math.max(dt, 4), .6); f.x = e.clientX; f.y = e.clientY; f.t = now;
  const on = f.pend ? 'b1' : f.cur, nid = btnAt(f.R, f.x, f.y, on, on || f.slid ? 16 : 6);
  if (nid === f.cur) { f.pend = null; return; }
  f.slid = true; if (nid === 'b1') { f.pend ??= now; fingerSettle(f, now); } else enterBtn(f, nid);
};
const fingerEnd = e => { const f = fingers.get(e.pointerId); if (!f) return; if (f.pend) enterBtn(f, 'b1'); fingers.delete(e.pointerId); if (f.cur) releaseBtn(f.cur); if (f.sprint) $('b3').classList.remove('pressed'); syncSprint(); };
// 沒按準：右半邊（左手模式是左半邊）落在鍵外面一點點也算按到；離得更遠的先跟著，滑進哪顆鍵就按哪顆
const padStart = e => {
  if (e.target !== pad || e.pointerId === joy.id || S.phase === 'replay' || S.phase === 'intro' || document.body.classList.contains('edit')) return;
  if (SET.lefty ? e.clientX > innerWidth * .5 : e.clientX < innerWidth * .5) return; const R = btnRects(); if (!R.length) return; const id = btnAt(R, e.clientX, e.clientY, null, 9); if (id) taps.delete(e.pointerId); fingerDown(e, id, R);
};
// 有些手指「放開」的通知會漏掉（系統手勢搶走、畫面太忙）。漏掉的話搖桿或按鍵會一直卡在按住的狀態，之後怎麼按都沒反應。
// 所以每次有新的手指碰到螢幕，就把已經不在螢幕上的手指全部清掉
function dropFingers(alive) {
  if (joy.id !== null && !alive(joy.id)) joyEnd({ pointerId: joy.id });
  for (const id of [...fingers.keys()]) if (!alive(id)) fingerEnd({ pointerId: id }); for (const id of [...taps.keys()]) if (!alive(id)) taps.delete(id);
}
// iPhone 上直接讀觸控事件：Safari 的指標事件在畫面忙的時候會被系統手勢取消，按了沒反應。其他裝置照舊用指標事件
const TOUCHIN = IOS || params.has('touchin'), byPointer = f => e => { if (!(TOUCHIN && e.pointerType === 'touch')) f(e); };
addEventListener('pointerdown', byPointer(e => { if (e.pointerType === 'touch' && e.isPrimary) dropFingers(id => id === e.pointerId); }), true);
for (const id of Object.keys(BTN)) $(id).addEventListener('pointerdown', byPointer(e => btnStart(id, e)));
pad.addEventListener('pointerdown', byPointer(e => { joyStart(e); padStart(e); }));
addEventListener('pointermove', byPointer(e => { joyMove(e); fingerMove(e); }));
addEventListener('pointerup', byPointer(e => { tapEnd(e); joyEnd(e); fingerEnd(e); }));
addEventListener('pointercancel', byPointer(e => { taps.delete(e.pointerId); joyEnd(e); fingerEnd(e); }));
if (TOUCHIN) {
  const each = (e, f) => { for (const t of e.changedTouches) f({ pointerId: 't' + t.identifier, clientX: t.clientX, clientY: t.clientY, target: t.target, preventDefault() { } }); };
  // iOS 26 的網址列收起來以後，畫面上的按鍵和實際碰得到的位置可能會錯開，手指會落在球場上：一樣照按鍵畫在哪裡來判斷
  const onPad = t => pad.contains(t) || (t === document.body || t === document.documentElement || $('game').contains(t)) && getComputedStyle(pad).display !== 'none' && getComputedStyle(pad).visibility !== 'hidden';
  const alive = e => { const L = new Set([...e.touches].map(t => 't' + t.identifier)); return id => typeof id !== 'string' || L.has(id); };
  addEventListener('touchstart', e => {
    if (document.body.classList.contains('edit')) return; dropFingers(alive(e)); let hit = false;
    each(e, q => { const b = q.target.closest?.('.btn'); if (b && BTN[b.id]) { hit = true; btnStart(b.id, q); } else if (onPad(q.target)) { hit = true; q.target = pad; joyStart(q); padStart(q); } });
    if (hit && e.cancelable) e.preventDefault();
  }, { passive: false, capture: true });
  addEventListener('touchmove', e => each(e, q => { joyMove(q); fingerMove(q); }), { passive: true });
  addEventListener('touchend', e => { each(e, q => { tapEnd(q); joyEnd(q); fingerEnd(q); }); dropFingers(alive(e)); }, { passive: true });
  addEventListener('touchcancel', e => { each(e, q => { taps.delete(q.pointerId); joyEnd(q); fingerEnd(q); }); dropFingers(alive(e)); }, { passive: true });
}
document.addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('touchmove', e => { if (!e.target.closest('.scrollable')) e.preventDefault(); }, { passive: false }); document.addEventListener('dblclick', e => e.preventDefault());
function readInput(dt) {
  pollFingers();
  if (params.has('botinput')) { inp.idleT = inp.mag < 0.15 ? inp.idleT + dt : 0; return; }
  let x = joy.dx, z = joy.dy; if (keys.KeyA || keys.ArrowLeft) x -= 1; if (keys.KeyD || keys.ArrowRight) x += 1; if (keys.KeyW || keys.ArrowUp) z -= 1; if (keys.KeyS || keys.ArrowDown) z += 1;
  // Rotate local input exactly once, before local play or transmission.
  // Bot input and guest packets are already in court coordinates.
  if(followView.active && (x||z)){
    const sn=followView.rightZ,cs=followView.rightX,right=x;
    x=cs*right-sn*z;z=sn*right+cs*z;
  }
  const m = hyp(x, z); if (m > 1) { x /= m; z /= m; } inp.x = x; inp.z = z; inp.mag = Math.min(1, m); const on = inp.b3 || keys.ShiftLeft || keys.KeyL;
  // 球鞋鍵：按不到 0.22 秒就放開＝快點一下（招式／換人）；按住＝衝刺。衝刺中放開再快點時，速度先保留一下，招式才不會卡住
  if (inp.dashD) { inp.dashD = false; inp.dashT = 0; inp.dashNew = true; inp.stillStart = m < .3 && ctrl && ball.holder === ctrl ? ctrl : null; } else if (on) inp.dashT += dt; inp.dashTail = Math.max(0, inp.dashTail - dt);
  // 短按留給胯下，從靜止開始長按才進入背打或試探步。衝刺中鬆開方向不會誤觸。
  if (!on || m >= .3 || inp.b1Down || inp.b2Down || inp.stillStart !== ctrl) inp.stillStart = null;
  if (inp.stillStart && inp.dashT >= .32) {
    inp.footHold = true;
    inp.stillStart = null;
  }
  if (inp.dashU) { inp.dashU = false; if (inp.dashT < 0.22) inp.b4Down = true; else inp.dashTail = 0.16; }
  inp.sprintHeld = on && inp.dashT > (ball.holder && ball.holder === ctrl ? 0.1 : 0) || inp.dashTail > 0; inp.idleT = inp.mag < 0.15 ? inp.idleT + dt : 0;
}

// ================= 轉播台：三個人同一場一起播 —— A 主播明峰、C 來賓阿翔（退役球員）、D 球評雅琪 =================
// 主播負責播球；來賓跟主播一來一往聊天（talk），出手、得分、犯規時主播直接插進來喊，兩位來賓跟著叫（yell），喊完再把話接回去。
// 語音檔在背景慢慢載，還沒載到就先只出字幕。
// cast(['in3:p', 'in3b:p', 'in3'], { p, pri, ttl, then }) 從幾種說法裡挑一句：「:p」＝喊球員名字、「_t」＝喊隊名、其餘＝一般台詞（挑最近沒講過的）
import VT from './voice.json';
import {watchMove,readMoveCall,moveCurrent} from './move-call.js';
import { voice } from './audio.js';
const CREW = { A: ['明峰', '#ffd34d', 0], C: ['阿翔', '#86d8ff', -0.34], D: ['雅琪', '#ffabcb', 0.34] }, VTXT = {}, VVAR = {}, PID = {}, TD = VT.talk || { D: [], B: {}, Y: {}, W: {}, U: [] };
VT.s ||= VT.n;   // 聊天時叫的名字（冠廷、子恆…）
VT.n.forEach((x, i) => { PID[x] = i; for (const k in VT.N) VTXT[k + ':' + i] = VT.N[k].replace('{n}', VT.s[i]); for (const k in TD.W) VTXT[k + ':' + i] = TD.W[k][1].replace('{n}', VT.s[i]); });
for (const k in VT.T) VT.t.forEach((x, i) => { VTXT[k + '_t' + i] = VT.T[k].replace('{t}', x); });
TD.U.forEach((y, k) => VT.t.forEach((x, i) => { VTXT[`up${k + 1}_t${i}`] = y.replace('{t}', x); }));
for (const k in VT.G) VVAR[k] = VT.G[k].map((x, i) => { VTXT[k + '.' + i] = x; return k + '.' + i; });
// Keep original audio IDs when selecting contact finishes.
VVAR.in3Contact=VVAR.in3.filter(id=>!VTXT[id].includes('空心'));
const TALKS = {}; for (const [id, ctx, ts] of TD.D) (TALKS[ctx] = TALKS[ctx] || []).push({ id, ctx, t: ts.map(([v, ov, x], i) => { const k = `T${id}.${i}`; VTXT[k] = x; return [v, ov, k]; }) });
for (const k in TD.K || {}) for (const v in TD.K[k]) TD.K[k][v].forEach((t, i) => { VTXT[`Tk_${k}.${i}`] = VTXT[`Tk_${k}.${i}`] || {}; VTXT[`Tk_${k}.${i}`][v] = t; });
const vtx = (v, k) => { const t = VTXT[k]; return t && typeof t === 'object' ? t[v] || '' : t || ''; };
const VO = { main: 'A', side: ['C', 'D'], P: {}, want: [], busy: false, fail: 0, any: false };
// 語音包：X_g＝播球、X_s＝短評、X_n＝喊名字、X_d＝對話（球賽中）、X_e＝對話（節間、暫停、介紹球員）、X_w＝來賓喊名字與比數；A_t＝教學
// 台北、高雄以外的球隊（X_c2＝新竹…）：喊名字、隊名、介紹球員，那一隊上場才下載；換掉的隊伍從記憶體清掉
function clubVo() { for (const f in VO.P) { const c = f.match(/_c(\d+)$/); if (c && !S.clubs.includes(+c[1])) delete VO.P[f]; } VO.want = VO.want.filter(f => !/_c\d+$/.test(f)); return S.clubs.filter(c => c > 1).flatMap(c => ['A_c' + c, 'C_c' + c, 'D_c' + c]); }
async function voLoad(...fs) {
  for (const f of fs) if (!VO.P[f] && !VO.want.includes(f) && VT.f && VT.f.includes(f)) VO.want.push(f);
  if (VO.busy || !SET.voice || (MANUAL && !params.has('vo'))) return; VO.busy = true;
  while (VO.want.length) {
    const f = VO.want[0], u = `vo${f}.bin`;
    try { const r = await fetch('assets/' + u + (__VER__[u] ? '?v=' + __VER__[u] : '')); if (!r.ok) throw new Error(u); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true); VO.P[f] = { ix: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), b, o: 4 + n }; VO.any = true; VO.want = VO.want.filter(x => x !== f); }
    catch (e) { if (++VO.fail > 8) { VO.want.length = 0; break; } VO.want.push(...VO.want.splice(VO.want.indexOf(f) < 0 ? VO.want.length : VO.want.indexOf(f), 1)); await new Promise(q => setTimeout(q, 2500)); }
  }
  VO.busy = false;
}
function voFind(v, key) { for (const s of ['l', 'g', 's', 'd', 'n', 'e', 'w', 'u', 't', 'c' + S.clubs[0], 'c' + S.clubs[1]]) { const P = VO.P[v + '_' + s]; if (P && P.ix[key]) return { P, c: P.ix[key] }; } return null; }
async function sndLoad() { // 現場音效（真人觀眾、拍球、球鞋、喇叭）
  if (MANUAL && !params.has('vo')) return; const u = 'snd.bin';
  for (let k = 0; k < 5; k++) { try { const r = await fetch('assets/' + u + (__VER__[u] ? '?v=' + __VER__[u] : '')); if (r.ok) { loadSounds(await r.arrayBuffer()); return; } } catch (e) { } await new Promise(q => setTimeout(q, 2500)); }
}
// 誰坐在轉播台：平常三個人一起，設定可以改成只有主播
function booth(solo) { VO.side = solo || SET.caster === 'A' ? [] : ['C', 'D']; voLoad('A_l', 'A_g', 'C_l', 'D_l', ...clubVo(), 'A_u', 'A_s', 'C_s', 'D_s', 'A_d', 'C_d', 'D_d', 'A_n', 'A_e', 'C_e', 'D_e', 'A_w', 'C_w', 'D_w'); }

const CA = { t: 0, cur: null, q: [], fx: [], free: 0, hist: [], who: 0, cd: {}, duck: 0 };
// ---------- 開口、閉嘴（每個人一條聲道，可以疊在一起） ----------
const SP = { A: null, C: null, D: null }, speaking = v => SP[v] && SP[v].end > CA.t ? SP[v] : null, anyone = () => speaking('A') || speaking('C') || speaking('D');
const later = (s, fn) => CA.fx.push([CA.t + s, fn]);
const clipDur = (v, k) => { const c = voFind(v, k); return c ? c.c[2] / 1000 : 0.4 + vtx(v, k).length * 0.165; };
function subtitle(v, t, sec) { const el = $('sub'), c = CREW[v]; el.textContent = t; if (c && VO.side.length) { const b = document.createElement('b'); b.textContent = c[0]; b.style.color = c[1]; el.prepend(b); } el.className = 'show'; clearTimeout(say.t); say.t = setTimeout(() => { if (S.tut && S.tut.text) el.textContent = S.tut.text; else el.className = ''; }, sec * 1000); }
function hush(v, t = 0.07) { const s = SP[v]; if (s && s.h && s.end > CA.t) voice.stop(s.h, t); SP[v] = null; }
// 被打斷時自然收口：在接下來 hi 秒內找說話的停頓（音量最小的地方）收住；duck＝先壓低到幾成（別人疊上來講）。回傳還要幾秒才安靜
function soften(v, hi = 0.9, duck = 0.5) {
  const s = speaking(v); if (!s) { SP[v] = null; return 0; } if (s.ks) { let i = 0; while (i + 1 < s.ks.length && s.t0 + s.B[i + 1] <= CA.t) i++; s.end = Math.min(s.end, s.t0 + s.B[i] + s.D[i]); } const left = s.end - CA.t; if (left < 0.22) return left; const E = s.h && s.h.env, i0 = Math.round((CA.t - s.t0) * 40); let cut = Math.min(left, hi * 0.6), b = 1e9;
  if (E) { const n = Math.min(Math.round(hi * 40), E.length - i0 - 1); for (let i = 3; i <= n; i++) { const e = ((E[i0 + i - 1] || 0) + 2 * (E[i0 + i] || 0) + (E[i0 + i + 1] || 0)) / 4, c = e + i / n * 0.12; if (c < b) { b = c; cut = i / 40; } if (e < 0.05) break; } }
  if (s.h) voice.fade(s.h, duck, cut); s.end = CA.t + cut; s.off = true; if (window.__cast) window.__cast.push([CA.t, v, '~~', cut, '（收口）']); return cut;
}
const linkKey = (k, v) => { const L = ((TD.K && TD.K[k] || {})[v] || []).map((t, i) => `Tk_${k}.${i}`).filter(x => (voFind(v, x) || !VO.any) && x !== linkKey[k + v]); if (!L.length) return null; return linkKey[k + v] = pick(L); };
// 接下來大概有幾秒比較平靜、可以聊天：快出手、快攻、球在空中時先不開口，才不會講到一半一直被切斷
function lull() {
  const ph = S.phase; if (ph !== 'live') return ph === 'dead' ? (S.next && S.next.live ? 5 : 8) : ph === 'ft' ? 3.6 : ph === 'inbound' ? 5.5 : 30; if (!['held', 'pass'].includes(ball.state)) return 0; const h = ball.holder, o = h || (ball.pass && ball.pass.to); if (!o) return 0; const d = distB(o), bx = basketX(o.team), tv = o.vel.x * Math.sign(bx - o.pos.x);
  if (!S.fc) return tv > 5 && opp(o).filter(q => Math.abs(q.pos.x - bx) < Math.abs(o.pos.x - bx)).length < 3 ? 0.8 : 6; if (S.shotClock < 7) return 0.5; if (o.post || (h && h.drib && speedOf(h) > 2.8 && d < 8)) return 0.3; return clamp((S.shotClock - 8) * 0.42, 0.8, 5.5) * (d < 4.5 ? 0.4 : 1);
}
function utter(v, key, o = {}) { if (typeof lvUse === 'function') lvUse(key); linkEvent('say', [v, key, o.txt || null]);
  const c = voFind(v, key), txt = o.txt || vtx(v, key), dur = clipDur(v, key); hush(v, 0.05); let h = null; if (c && SET.voice && !muted && (!MANUAL || params.has('vo'))) h = voice.play(v + key, () => c.P.b.slice(c.P.o + c.c[0], c.P.o + c.c[0] + c.c[1]), o.gain || 1, CREW[v][2]);
  SP[v] = { key, h, t0: CA.t, end: CA.t + dur, dur }; if (!CA.duck) { CA.duck = 1; voice.duck(true); } if (o.sub !== false) { subtitle(v, txt, dur + 0.5); (window.__log = window.__log || []).push(`${S.gameT.toFixed(1)} [${v}] ${txt}`); } if (window.__cast) window.__cast.push([CA.t, v, key, dur, txt || '♪' + key]); return dur;
}
function castReset() { for (const v in SP) hush(v); CA.cur = null; CA.q.length = CA.fx.length = 0; CA.cd = {}; CA.free = CA.t; CA.duck = 0; CA.hold = 0; TK.d = null; TK.last = {}; voice.duck(false); }
function cast(list, o = {}) {
  if ($('title').classList.contains('show') || (o.pr != null && Math.random() > o.pr) || ((o.pri || 1) < 3 && ['timeout', 'break', 'over', 'intro', 'replay'].includes(S.phase))) return null;
  if (o.cd) { const c = o.cdk || list[0]; if ((CA.cd[c] || 0) > CA.t) return null; CA.cd[c] = CA.t + o.cd; }
  if (o.flush) CA.q.length = 0; const L = { list, o, t0: CA.t, pri: o.pri || 1, ttl: o.ttl ?? 0.6 }; CA.q.push(L); return L;
}
function castPick(L, v) {
  const all = [];
  for (const k of L.list) { const ks = k.endsWith(':p') ? (L.o.p && PID[L.o.p.name] != null ? [k.slice(0, -1) + PID[L.o.p.name]] : []) : k.endsWith('_t') ? [k + S.clubs[L.o.team || 0]] : VVAR[k] || (VTXT[k] || k.startsWith('tut') ? [k] : []), ok = VO.any && VO.P[VO.main + '_g'] || L.o.v ? ks.filter(x => voFind(v, x)) : ks; if (ok.length) all.push(ok); }
  if (!all.length) return null; const fresh = all.map(a => a.filter(x => !CA.hist.includes(x))).filter(a => a.length); if (fresh.length) return pick(pick(fresh));
  let best = null, b = 1e9; for (const x of all.flat()) { const i = CA.hist.lastIndexOf(x); if (i < b) { b = i; best = x; } } return best;
}
function castStart(L) {
  if (L.alts) { const v = VO.main; if (L.o.ok && !L.o.ok()) return false; const ks = seqPick(L.alts, L.o, v); if (!ks) return false; for (const k of ks) if (!plainKey(k)) lvUse(k); if (ks.every(plainKey)) LV.at['~' + ks[0]] = CA.t; const dur = utterSeq(v, ks, L.o); CA.cur = { L, key: ks[0], v, t0: CA.t, end: CA.t + dur, pri: L.pri }; if (L.o.yell) yell(L.o.yell, L.o.ypr); return true; }
  let v = L.o.v || VO.main, key = null; if (L.o.side) { const W = VO.side.slice(); if (!W.length) return false; if (L.o.who == null ? CA.who++ % 2 : L.o.who) W.reverse(); for (const x of W) { if (speaking(x)) continue; key = castPick(L, x); if (key) { v = x; break; } } } else key = castPick(L, v); if (!key) return false;
  const dur = utter(v, key, { txt: L.o.txt }); CA.cur = { L, key, v, t0: CA.t, end: CA.t + dur, pri: L.pri }; CA.hist.push(key); if (CA.hist.length > 60) CA.hist.shift(); if (L.o.yell) yell(L.o.yell, L.o.ypr); if (!voFind(v, key) && VO.fail > 8 && !VO.any) robot(L.o.txt || VTXT[key]); return true;
}
// 主播在喊的同時，旁邊兩位跟著叫：yes 進球、wow 灌籃火鍋、no 沒進、up 出手
function yell(k, pr = 0.85) { let d = rand(0.12, 0.4); for (const v of Math.random() < 0.5 ? VO.side : VO.side.slice().reverse()) { const n = ((TD.Y[k] || {})[v] || []).length, ks = []; for (let i = 0; i < n; i++) if (voFind(v, `Ty_${k}.${i}`)) ks.push(`Ty_${k}.${i}`); if (!ks.length || Math.random() > pr) continue; const key = ks.length > 1 ? pick(ks.filter(x => x !== yell['l' + v])) : ks[0]; yell['l' + v] = key; later(d, () => utter(v, key, { gain: 0.62, sub: false })); d += rand(0.1, 0.45); } }
// 附和：0 嗯、對…  1 笑
const LAUGH = /哈哈/; function backch(v, laugh, full) { const L = (TD.B[v] || []).map((t, i) => [t, `Tb.${i}`]).filter(([t, k]) => LAUGH.test(t) === !!laugh && k !== backch['l' + v] && voFind(v, k)); if (!L.length || speaking(v)) return; const k = pick(L)[1]; backch['l' + v] = k; utter(v, k, full ? {} : { gain: laugh ? 0.62 : 0.5, sub: false }); }

// ---------- 三人對話 ----------
const TK = { d: null, i: 0, at: 0, end: 0, v: null, cut: 0, until: 0, pri: 0, ok: null, then: null, last: {}, seen: store.get('tkseen', []) };
const talkDur = d => d.t.reduce((s, [v, , k]) => s + clipDur(v, k) + 0.12, 0), talkable = d => VO.any && VO.P.A_g ? d.t.every(([v, , k]) => voFind(v, k)) : true;
// 起一段對話。ctx＝場合；pr 機率；max 最多幾秒；gap 同一段至少隔幾秒才能再講；ok() 變成 false 就不講了；wait 停多久才開口
function talk(ctx, o = {}) {
  if (!VO.side.length || (TK.d && (o.pri || 0) <= TK.pri && !TK.until) || (o.pr != null && Math.random() > o.pr) || $('title').classList.contains('show')) return false;
  const L = []; for (const c of [].concat(ctx)) for (const d of TALKS[c] || []) if (CA.t - (TK.last[d.id] ?? -1e9) > (o.gap ?? 600) && talkable(d) && talkOK(d) && !(o.max && talkDur(d) > o.max + (d.id[0] === 'x' ? 3.5 : 0)) && !(o.id && d.id !== o.id)) L.push(d);
  if (!L.length) return false; const old = d => TK.seen.lastIndexOf(d.id) > TK.seen.length - 45 && TK.seen.includes(d.id), x0 = L.filter(d => d.id[0] === 'x' && !old(d)), xs = Math.random() < 0.7 ? x0 : []; if (o.max && L.every(old) && Math.random() < 0.6) return false;   /* 最近幾場才聊過的，多半改講單句 */ if (xs.length) L.splice(0, L.length, ...xs); const nw = L.filter(d => !TK.seen.includes(d.id)), d = nw.length ? pick(nw) : L.sort((a, b) => TK.seen.lastIndexOf(a.id) - TK.seen.lastIndexOf(b.id))[0];
  if (TK.d) for (const v in SP) { const q = speaking(v); if (q && q.key.startsWith('T' + TK.d.id + '.')) soften(v, 0.8, 0.4); }
  TK.seen.push(d.id); if (TK.seen.length > 100) TK.seen.shift(); store.set('tkseen', TK.seen); TK.last[d.id] = CA.t; Object.assign(TK, { d, i: 0, at: CA.t + (o.wait ?? 0.12), end: 0, v: null, cut: 0, until: 0, rep: -1, pri: o.pri || 0, ok: o.ok || null, then: o.then || null, redo: 0, w0: 0, cutT: 0 }); return true;
}
function endTalk() { const f = TK.then, done = TK.d && TK.i >= TK.d.t.length; TK.d = null; TK.v = null; TK.until = 0; TK.then = null; CA.free = CA.t; if (f && done) f(); }
function cutTalk(n) { // 主播插進來：來賓聲音壓低、講到停頓才收；主播自己在聊的話也等這半句講完。沒講完的那句等一下接回去重講。回傳主播要等幾秒才開口
  const T = TK; let w = 0; for (const v of ['A', 'C', 'D']) { const s = speaking(v); if (!s || s.off || !s.key.startsWith('T' + T.d.id + '.')) continue; if (v === T.v && (CA.t - s.t0) / s.dur < 0.22 && T.rep !== T.i) { T.rep = T.i; T.i--; T.redo = 1; } const c = soften(v, v === 'A' ? (n.pri >= 6 ? 0.25 : 0.42) : 1.0, v === 'A' ? 1 : 0.45); if (v === 'A') w = c; else if (n.pri < 6 && Math.random() < 0.4) { const k = linkKey('in', v); if (k) later(c + 0.04, () => { if (!speaking(v)) utter(v, k, { gain: 0.6, sub: false }); }); } }
  const nx = T.d.t[T.i]; T.v = null; T.cutT = CA.t; T.until = CA.t + 13; if (++T.cut > 2 || !nx || /^a/.test(T.d.ctx) || (nx[1] && !T.redo) || VTXT[nx[2]].length < 6 || LAUGH.test(VTXT[nx[2]])) endTalk(); return w;
}
function talkTick() {
  const T = TK; if (!T.d) return; if (T.ok && !T.ok()) { if (!speaking(T.v || 'A') || CA.t > T.end) endTalk(); return; }
  if (T.until) { if (CA.t > T.until) { endTalk(); return; } if (CA.cur || CA.q.length || anyone() || CA.t - CA.free < 0.45 || ball.state === 'shot' || lull() < 2.2) return; T.until = 0; T.w0 = 0; T.at = CA.t + rand(0.05, 0.3); const nx = T.d.t[T.i]; if (nx && T.i > 0 && (T.redo || CA.t - T.cutT > 5) && Math.random() < 0.5) { const v = nx[0] !== 'A' && Math.random() < 0.35 ? 'A' : nx[0], k = linkKey('bk', v); if (k) T.at = CA.t + utter(v, k) + 0.05; } T.redo = 0; }
  if (CA.t < T.at || CA.cur) return; if (T.i >= T.d.t.length) { endTalk(); return; }
  const [v, , k] = T.d.t[T.i], s = speaking(v); if (s) { T.at = s.end + 0.06; return; } if (T.d.ctx[0] !== 'a' && clipDur(v, k) * 0.75 > lull()) { T.w0 = T.w0 || CA.t; if (CA.t - T.w0 > 11) endTalk(); else T.at = CA.t + 0.12; return; } if (T.w0 && CA.t - T.w0 > 3.5 && T.i > 0) { T.w0 = 0; const l = Math.random() < 0.6 && linkKey('bk', v); if (l) { T.at = CA.t + utter(v, l) + 0.05; return; } } T.w0 = 0; const dur = utter(v, k), nx = T.d.t[++T.i], o = ['A', 'C', 'D'].filter(x => x !== v && (!nx || x !== nx[0])); T.v = v; T.end = CA.t + dur; T.at = T.end + (nx ? nx[1] ? -Math.min(0.32, dur * 0.16) : rand(0.03, 0.24) : 0.1);
  if (LAUGH.test(VTXT[k])) { if (o.length && Math.random() < 0.7) later(rand(0.12, 0.35), () => backch(pick(o), true)); } else if (dur > 2 && o.length && Math.random() < 0.36) later(dur * rand(0.55, 0.86), () => backch(pick(o), false));
}
function castTick(dt) {
  if (S.paused) { if (CA.cur || TK.d || anyone()) { for (const v in SP) hush(v); CA.cur = null; CA.q.length = CA.fx.length = 0; TK.d = null; } return; }
  CA.t += S.slowmo > 0 && !MANUAL ? dt / 0.4 : dt;   // 慢動作時語音照正常速度播
  for (let i = CA.fx.length - 1; i >= 0; i--) if (CA.t >= CA.fx[i][0]) CA.fx.splice(i, 1)[0][1]();
  if (CA.t < (CA.hold || 0)) return;   // 等前一個人收完口
  const Q=CA.q;
  for(let i=Q.length-1;i>=0;i--){
    const {o,t0,ttl}=Q[i];
    // A conversation can stretch the relative TTL. A live call still
    // has to belong to this possession when the announcer starts it.
    const staleSteal=o.id==='stl' && (CA.t-t0>1.05 || S.phase!=='live' || S.poss!==o.p.team);
    if(staleSteal || CA.t-t0>ttl || (o.moveCall && (S.phase!=='live' || ball.state!=='held' ||
        !moveCurrent(o.moveCall,ball.holder))))Q.splice(i,1);
  }
  const c = CA.cur; let n = null; for (const L of Q) if (!n || L.pri > n.pri) n = L;
  if (c) {
    const left = c.end - CA.t, done = left <= (c.L.o.then ? 0.1 : 0);
    if (done) { CA.cur = null; CA.free = CA.t; for (const x of c.L.o.then || []) if (typeof x === 'function') x(); else cast(x[0], x[1]); return; }
    if (n && n.pri > c.pri && left > 0.28) { const w = soften(c.v, n.pri >= 6 ? 0.24 : 0.4, 1); CA.cur = null; CA.free = CA.t - 9; n.ttl += w; CA.hold = CA.t + w; if (window.__cast) window.__cast.push([CA.t, c.v, '--', 0, '（被打斷）']); } else return;
  }
  if (CA.duck && !anyone() && !Q.length && CA.t - CA.free > 0.35 && (!TK.d || TK.until)) { CA.duck = 0; voice.duck(false); }
  const T = TK.d && !TK.until; if (!n) { talkTick(); return; }
  if (T) { const mid = CA.t < TK.end - 0.12; if (n.pri < 3 || n.o.ins) { if (n.pri < 3 || mid) { talkTick(); return; } } else { const s = ['C', 'D', 'A'].map(speaking).find(x => x && !x.off && x.key.startsWith('T' + TK.d.id + '.')); if (n.pri <= 4 && s && s.end - CA.t < 0.95) return; /* 快講完了，讓他講完 */ let w = cutTalk(n); if (n.pri < 6 && /^(drive|beat|oreb)/.test(n.list[0]) && Math.random() < 0.3) { const k = linkKey('in', 'A'); if (k) { later(w, () => utter('A', k)); w += clipDur('A', k) + 0.02; } } if (w > 0.03) { n.ttl += w + 0.1; CA.hold = CA.t + w; return; } } } // 聊天中：小事不插嘴；罰球進不進在句子中間插一句；大事直接打斷
  const idle = CA.t - CA.free; if (!T && (idle < (n.alts ? (n.pri <= 1 ? 0.12 : 0) : n.pri <= 1 ? 0.8 : n.pri === 2 ? 0.35 : 0) || (!n.alts && n.pri <= 2 && CA.t - n.t0 < 0.1))) return;
  Q.splice(Q.indexOf(n), 1); if (!castStart(n)) for (const x of n.o.then || []) if (typeof x === 'function') x();
}
const SIDE = (list, pr, o) => [list, { side: true, pr, pri: 3, ttl: 0.5, ...o }], CHAT = (ctx, pr, o) => () => talk(ctx, { pr, pri: 2, ...o });

// ================= 實況：照場上真的發生的事講 =================
// 1 事實：factsOf／LV 記下這一球「真的」怎麼發生的（接球就投還是運球拔起來、有沒有人防、補防到了沒、短了還是長了……）
// 2 主播：動作、名字、數字各是一小段錄音，照事實接起來（live）。同一段話隔很久才會再用；沒有新鮮的講法、又不是大事，就不講，讓現場的聲音出來
// 3 來賓：每一句短評前面都寫著要符合哪些事實（voice.json 的 live.F），全部符合才講，而且一場只講一次
// 重要程度：1 傳導、2 切入與招式、3 出手、4 籃板犯規、5 沒進與抄截、6 得分與火鍋、7 節次與勝負
const LVT = VT.live || { Q: {}, QT: {}, F: [] }, PB = { hot: {}, shot: null, sc: false, ibn: 0, last10: false, ball: null };
for (const k in LVT.Q) VVAR['q' + k] = LVT.Q[k].map((x, i) => { VTXT[`q${k}.${i}`] = x; return `q${k}.${i}`; });
for (const k in LVT.QT) VT.t.forEach((x, i) => { VTXT[`${k}_t${i}`] = LVT.QT[k].replace('{t}', x); });
// 批評的條件：符合這些的句子優先講（該檢討的時候不要只講別的）
const NEG = new Set(['waste', 'hasty', 'bad', 'bettermate', 'again', 'waste2', 'blind2', 'cold5', 'twice', 'gagain', 'tov3', 'teamtov', 'bonus', 'clk5', 'f3half', 'viol', 'rv', 'hog1', 'stuck9', 'mine']), NEGSHOT = ['waste', 'hasty', 'bad', 'bettermate'], negShot = F => !!F && F.has('miss') && NEGSHOT.some(x => F.has(x));
// 名字：n「冠廷，」、nk「冠廷喔，」、nm「冠廷！」、nx「冠廷啦！」。數字整句錄：hi／lo 是比數，其他是個人或球隊的數據
for (const k in LVT.NM || {}) VT.s.forEach((x, i) => { VTXT[k + ':' + i] = LVT.NM[k].replace('{n}', x); });
for (let k = 0; k <= 120; k++) { VTXT['hi:' + k] = k + ' 比 '; VTXT['lo:' + k] = k + '。'; }
for (const a in LVT.M || {}) for (const k in LVT.M[a]) VTXT[a + ':' + k] = LVT.M[a][k];
LVT.F.forEach(([, , t], i) => { VTXT['F' + i] = t; });
// 以前錄的來賓短評也照事實用：[誰（空的＝兩位都有錄）, 事實, 代號]
const OLDF = [['', 'in three n3', 'k3.0'], ['', 'in three open near3', 'k3.1'], ['', 'in three cs', 'k3.2'], ['', 'in dunk', 'kd.0'], ['', 'blk', 'kb.0'], ['', 'stl lane', 'ks.0'], ['', 'stl poke', 'ks.1'], ['', 'in lay beat nohelp', 'kl.0'], ['', 'in lay beat', 'kl.1'], ['', 'miss jump early tight', 'km.0'], ['', 'miss bettermate', 'km.1'], ['', 'foul reach', 'kf.0'], ['', 'foul reach', 'kf.1'], ['', 'oreb', 'ko.0'], ['', 'and1', 'ka.0'], ['', 'in dish gpass', 'kp.0'], ['', 'ankle', 'kx.0'], ['', 'crunch', 'kg.0'], ['', 'close late', 'kg.1'], ['', 'lead late', 'ku.0'], ['', 'run8', 'kn.0'], ['', 'dreb wastight', 'ky.0'], ['', 'in fb', 'kv.0'], ['', 'tired late', 'ke.0'], ['', 'patient', 'kz.0'], ['', 'crunch', 'kc.0'], ['C', 'in hotp', 'chot:p'], ['D', 'in hotp', 'dhot:p'], ['D', 'in good dish', 'dsm:p']];
const FL = [...LVT.F.map(([w, f, t, s], i) => ({ w, f: f.split(' '), k: 'F' + i, s })), ...OLDF.map(([w, f, k]) => ({ w, f: f.split(' '), k }))];
const MEM = store.get('vomem', {});   // 每一句最近用過幾次：跨場也輪流，不會每場都聽到同一句
const LV = { used: {}, at: {}, po: null, sf: null, ps: null, say: null, nar: 0, scoreT: 0, scoreN: 0, marks: {}, dr: null, miss: 0, run: [0, 0], swing: 0, lead: 0, ft: null, foul: {}, ms: {}, orb: null, ct: null, chat: 0, opn: {}, btn: {}, bad: {}, leak: [0, 0], sel: [0, 0], rb: null, hh: null, rv: {} };
const lvAge = k => CA.t - (LV.at[k] ?? -1e6), lvUse = k => { LV.at[k] = CA.t; MEM[k] = (MEM[k] || 0) + 1; };
const lvSave = () => { let m = 1e9; for (const k in MEM) m = Math.min(m, MEM[k]); if (m > 3 && m < 1e9) for (const k in MEM) MEM[k] -= m; store.set('vomem', MEM); };
const hasVo = (v, k) => !VO.any || !!voFind(v, k);

// ---------- 把一句話接出來 ----------
// 一種講法是一串小段：'n'／'nm'／'nx'＝名字（平穩／拉高／大喊）、'#pt:12'＝帶數字的整句、'=xxx'＝以前錄的整句（可以帶 :p、_t）、其他＝VVAR['q…'] 裡挑一個最久沒用的
function slotKey(s, o, v) {
  if (typeof s === 'object') return slotKey(s.s || 'n', { ...o, p: s.p ?? o.p, team: s.t ?? o.team }, v);
  if (s[0] === '#') { const k = s.slice(1); return VTXT[k] && hasVo(v, k) ? k : null; }
  if (s === 'n' || s === 'nm' || s === 'nx') { const i = o.p && PID[o.p.name]; if (i == null) return null; let k = (s === 'n' && o.nk && v === 'A' && Math.random() < 0.5 ? 'nk' : s) + ':' + i; if (!hasVo(v, k)) k = hasVo(v, 'n:' + i) ? 'n:' + i : null; return k; }
  let L; if (s[0] === '=') { const b = s.slice(1); L = b.endsWith(':p') ? (o.p && PID[o.p.name] != null ? [b.slice(0, -1) + PID[o.p.name]] : []) : b.endsWith('_t') ? [b + S.clubs[o.team || 0]] : VVAR[b] || (VTXT[b] ? [b] : []); } else if (s.startsWith('t:')) L = [s.slice(2) + '_t' + S.clubs[o.team || 0]]; else L = VVAR['q' + s] || [];
  L = L.filter(k => hasVo(v, k)); if (!L.length) return null; L = L.slice().sort((a, b) => (LV.at[a] ?? -1e6) - (LV.at[b] ?? -1e6) || (MEM[a] || 0) - (MEM[b] || 0)); return L[Math.floor(Math.random() * Math.random() * Math.min(L.length, 3))];
}
const plainKey = k => /^(n|nk|nm|nx|hi|lo|pt|rb|as|to|tt|tm|rn|sa|fa|sb|pc):/.test(k);
// 從幾種講法裡挑：越久沒講過的機會越大；全部都在 o.gap 秒內講過就算了（must 除外）
function seqPick(alts, o, v) {
  const C = []; for (const a of alts) { const ks = a.map((s, i) => slotKey(s, i < a.length - 1 && /^(#|half|hold|post|still|sub|foul|two|one|f\d)/.test(a[i + 1]) ? { ...o, nk: true } : o, v));   /* 「冠廷喔，」只放在後面還有話要講的時候 */ if (ks.some(k => !k)) continue; let age = 1e6; for (const k of ks) if (!plainKey(k)) age = Math.min(age, lvAge(k) * (k[0] === 'q' ? 1 : 0.3)); if (ks.every(plainKey)) age = lvAge('~' + ks[0]) * 6; C.push([age, ks]); }
  if (!C.length) return null; const F = C.filter(c => c[0] > (o.gap ?? 30)); if (!F.length) return o.must ? C.sort((a, b) => b[0] - a[0])[0][1] : null; let s = 0; for (const c of F) s += c[2] = Math.min(c[0], 240) ** 1.4; let r = Math.random() * s; for (const c of F) if ((r -= c[2]) <= 0) return c[1]; return F[0][1];
}
// 主播講一句：alts＝幾種講法；ok＝開口那一刻還是不是真的
function live(alts, o = {}) {
  if ($('title').classList.contains('show') || o.pr != null && Math.random() > o.pr) return null; if (o.cd) { const c = 'cd' + o.cdk; if ((CA.cd[c] || 0) > CA.t) return null; CA.cd[c] = CA.t + o.cd; }
  const L = { list: [o.id || 'live'], alts, o, t0: CA.t, pri: o.pri || 1, ttl: o.ttl ?? 0.4 }; CA.q.push(L); return L;
}
// 連著播好幾段：由聲音卡的時鐘排好（voice.chain），前後重疊一點點，聽起來是一句話
const seqClips = (v, ks, D_, g) => { if (!SET.voice || muted || MANUAL && !params.has('vo')) return null; const L = ks.map((k, i) => { const c = voFind(v, k); return c && { id: v + k, dur: D_[i], bytes: () => c.P.b.slice(c.P.o + c.c[0], c.P.o + c.c[0] + c.c[1]) }; }); return L.every(x => x) ? voice.chain(L, g, CREW[v][2], 0.05) : null; };
function utterSeq(v, ks, o = {}) {
  linkEvent('seq', [v, ks.join('+')]); const D_ = ks.map(k => clipDur(v, k)), J = 0.05, B = []; let t = 0; for (const d of D_) { B.push(t); t += d - J; } const dur = t + J; hush(v, 0.05);
  const txt = ks.map((k, i) => /^n:/.test(k) && !ks[i + 1] ? (VTXT[k] || '').replace('，', '。') : VTXT[k] || '').join('');
  SP[v] = { key: ks[0], ks, D: D_, B, txt, t0: CA.t, end: CA.t + dur, dur, h: seqClips(v, ks, D_, o.gain || 1) }; if (!CA.duck) { CA.duck = 1; voice.duck(true); }
  if (o.sub !== false) { subtitle(v, txt, dur + 0.5); (window.__log = window.__log || []).push(`${S.gameT.toFixed(1)} [${v}] ${txt}`); } if (window.__cast) window.__cast.push([CA.t, v, ks.join('+'), dur, txt, o.why || '']); return dur;
}

// ---------- 事實 ----------
const rimRel = (p, q) => { const bx = basketX(p.team), d = distB(p) || 1, ux = (bx - p.pos.x) / d, uz = -p.pos.z / d, dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z; return [dx * ux + dz * uz, dx * uz - dz * ux, hyp(dx, dz)]; };   // 在我和籃框這條線上：前後、左右、距離
function regionOf(p) { const s = S.attack[p.team], u = BASKET_X - p.pos.x * s, z = Math.abs(p.pos.z), d = distB(p); if (d < 3.1) return 'low'; if (z > 6 && u < 3.4) return 'corner'; if (d > 6.4 && z < 2.6) return 'top'; if (d > 6.2 && z >= 2.6) return 'wing'; if (d > 3.8 && d < 5.9 && z < 3) return 'elbow'; return null; }
// 起手那一刻看到的一切
function factsOf(p) {
  const F = new Set(), g = guardOf(p), d = distB(p), k = p.shotKind || (p.action === 'dunk' ? 'dunk' : p.action === 'layup' ? 'layup' : 'jump'), three = k === 'jump' && isThreeSpot(p.pos.x, p.pos.z, p.team), [nd, cd] = nearestOpp(p), G = g ? rimRel(p, g) : [9, 9, 9], since = S.gameT - (p.catchT ?? -9), ps = LV.ps, dish = ps && ps.to === p && S.gameT - ps.t < 2.4 && since < 1.9 && !ps.used, helpers = opp(p).filter(q => q !== g && !downed(q)).map(q => rimRel(p, q)).filter(r => r[0] > 0 && r[0] < d + 0.6 && Math.abs(r[1]) < 1.1 && r[2] < 2.2).length;
  const drib = p.drib || S.gameT - (p.pickAt ?? -9) < 1.1; F.k = k; F.p = p; F.g = g; F.t = S.gameT; F.d = d; F.team = p.team; F.three = three;
  if (k === 'jump') { F.add('jump'); F.add(three ? 'three' : 'mid'); if (p.fade) F.add('fade'); if (p.lastMove === 'stepback' && p.lastMoveT > 0) F.add('step'); else if (drib && since > 0.9) F.add('pull'); if (!drib && since < 1.1) F.add('cs'); if (three && d > 8.7) F.add('far'); { const r = three && regionOf(p); if (r === 'corner' || r === 'wing') F.add(r); } }
  else if (k === 'layup') { F.add(p.floater ? 'float' : 'lay'); if (p.reverse) F.add('rev'); if (p.lastMove === 'spin' && p.lastMoveT > 0) F.add('spin'); if (p.slash) F.add('slash'); if (p.act && (p.act.name === 'gl2' || p.act.c?.j?.bs === 'gl2')) F.add('euro'); } else F.add(k);   // dunk、hook、tip
  const out = k === 'jump' && d > 8.7;   // 離籃框太遠：旁邊沒有人不叫「空檔」，也沒有所謂機會好不好
  if (!out) { F.add('range'); if (cd > 1.9) F.add('open'); if (cd > 2.4 && three) F.add('near3'); } if (cd < 1.05) F.add('tight'); if (cd < 2.4) F.add('near2'); F.cd = cd; if (G[0] > 0.3 && Math.abs(G[1]) < 1.2) F.add('front'); if (speedOf(p) < 1.3) F.add('set'); if (speedOf(p) > 3.4) F.add('run'); if (LV.dr && S.gameT - LV.dr.t < 3) F.add('drv');
  if (opp(p).filter(q => !downed(q) && hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < 2).length >= 2) F.add('crowd2'); { const rg = rimGuard(p); if (rg && rg.role >= 3) F.add('rimbig'); }
  // 這個出手選得好不好：起手時的期望得分（不看玩家放開的時機），跟隊友現在最好的機會比，再看時間、是不是剛拿到球就丟
  { const pt = three ? 3 : 2, ev = F.ev = shotProb(p, d, k === 'jump' ? roomAtRelease(p) : contest(p)[1], three, k) * pt, low = S.shotClock < 5 || S.clock < 5, since0 = LV.po && LV.po.team === p.team ? S.gameT - LV.po.t0 : 99; let mate = 0, near = 0; for (const t of teams[p.team]) { if (t === p || downed(t) || airborne(t)) continue; if (hyp(t.pos.x - p.pos.x, t.pos.z - p.pos.z) < 12 && inFront(t.team, t.pos.x) && laneClear(p, t)) mate = Math.max(mate, mateChance(p, t)); if (distB(t) < 10) near++; } F.mate = mate; { const M = teams[p.team].filter(t => t !== p); if (!M.some(t => distB(t) < Math.max(8, d - 0.5))) F.add('alone'); if (!M.some(t => t.pos.x * S.attack[p.team] > 0.3)) F.add('nofront'); if (LV.rb && LV.rb.p === p && S.gameT - LV.rb.t < 3.6) F.add('fromreb'); if (!opp(p).some(q => distB(q, p.team) < 3)) F.add('norim'); if (LV.rb && LV.rb.p.team === p.team && S.gameT - LV.rb.t < 8) F.add('fbreb'); }
    if (k === 'jump') { if (d > 10.4) F.add('heave'); else if (d > 8.9) F.add('deep'); if (d > 8.9 && !low && S.shotClock > 9) F.add('waste'); if (d > 8.9 && (S.clock < 3 || S.shotClock < 2.5)) F.add('buzzer'); }
    const hasty = k === 'jump' && since0 < 3.2 && !low && (near < 2 || ev < 0.9) && !(three && !out && cd > 2.4 && ev > 1.05); if (hasty) F.add('hasty'); if (!low && mate > 1.02 && mate > ev + 0.42) F.add('bettermate'); else F.add('nomate');
    if (!out && !hasty && ev > 0.95 && mate < ev + 0.35) F.add('good'); if (!low && ev < 0.62 && !F.has('heave') && !(distB(p) < 5 && nearestOpp(p)[1] > 2)) F.add('bad'); } if (G[0] < 0.15 && G[2] > 0.6 && (k === 'layup' || k === 'dunk')) F.add('beat'); F.add(helpers ? 'help' : 'nohelp'); if (k === 'jump') { F.delete('nohelp'); F.delete('help'); if (LV.ct && LV.ct.p === p && LV.ct.off > 3.2 && LV.ct.in) F.add('help'); }   // 投籃的 help＝守他的人是跑去補別人才放空的
  if (dish) { F.add('dish'); F.from = ps.from; if (ps.crowd >= 2) F.add('draw'); if (k === 'layup' || k === 'dunk' || ps.crowd >= 2 || hyp(ps.x - p.pos.x, ps.z - p.pos.z) > 8.5) F.add('gpass'); if (ps.cut && (k === 'layup' || k === 'dunk')) F.add('cutin'); } const T = S.trans && S.trans.team === p.team || S.back && S.back.team === p.team; if (T && LV.po && S.gameT - LV.po.t0 < 6.5 && opp(p).filter(q => distB(q, p.team) < d - 0.3 && !downed(q)).length < 3) F.add('fb');
  if (S.shotClock > 14 && !F.has('fb')) F.add('early'); if (S.quarter >= 4 && S.clock < S.qlen * 0.35 && Math.abs(S.score[0] - S.score[1]) <= 6) F.add('crunch'); if (S.shotClock < 3.6) F.add('clocklow'); if (p.sta < 0.5) F.add('tired'); if (LV.orb && LV.orb.p === p && S.gameT - LV.orb.t < 1.6) F.add('put'); if (p.st.tpm >= 2 && three) F.near3 = 1;
  if (g && !downed(g) && !F.has('help') && cd > 2.2 && G[2] > 2.2) F.add('mine');   // 沒有人防是因為守他的人自己離太遠（不是跑去補別人）
  return F;
}
const flightInfo = (sh, F) => { const f = sh && sh.flight, p = F.p; if (!f) return; if (f.boards) F.add('bank'); if (f.rims > 1) F.add('rimmy'); if (!f.boards && !f.rims) F.add('clean'); F.rims = f.rims; if (f.rims) { const dx = basketX(p.team) - (p.shotX ?? p.pos.x), dz = -(p.shotZ ?? p.pos.z), l = hyp(dx, dz) || 1; F.lip = (f.firstX * dx + f.firstZ * dz) / l; } };   // lip：第一次碰框在近的那一邊（-1）還是遠的那一邊（+1）
// 來賓：挑一句事實全部符合、這一場還沒講過的
function factLine(F, o = {}) {
  if (!VO.side.length || !F) return false; const L = []; for (const e of FL) { if (LV.used[e.k + (e.w || '')] || !e.f.every(x => F.has(x))) continue; const k = e.k.endsWith(':p') ? (F.p && PID[F.p.name] != null ? e.k.slice(0, -1) + PID[F.p.name] : null) : e.k; if (!k) continue; for (const v of e.w ? [e.w] : ['C', 'D']) if (VO.side.includes(v) && !speaking(v) && hasVo(v, k) && lvAge(k) > 500) L.push([e, v, k, e.f.length * 2.2 + (v !== LV.lastV ? 1 : 0) - (MEM[k] || 0) * 1.6 + Math.random() * 2.4 - (e.k.startsWith('k') ? 1.5 : 0) + (e.f.some(x => NEG.has(x)) ? 1.6 : 0)]); }
  if (!L.length) return false; L.sort((a, b) => b[3] - a[3]); const [e, v, k] = L[0]; if (o.max && clipDur(v, k) > o.max) return false; LV.used[e.k + (e.w || '')] = 1; lvUse(k); LV.lastV = v; const who = e.s && F[e.s], ni = who && PID[who.name], nk = ni != null && 'n:' + ni, ks = nk && hasVo(v, nk) && Math.random() < 0.5 && !(o.max && clipDur(v, nk) + clipDur(v, k) > o.max + 0.8) ? [nk, k] : [k], d = utterSeq(v, ks, { why: [...F].join(' ') }); CA.free = CA.t + d; LV.factT = CA.t + d;
  // 朋友聊天：講完一句，旁邊的人常常會接一聲（對啊、真的耶、哈哈），不會一個人自己講完就沒了
  if (Math.random() < 0.5) { const w = pick(['A', 'C', 'D'].filter(x => x !== v && (x === 'A' || VO.side.includes(x)))); later(d + rand(0.03, 0.28), () => { if (w && !anyone() && !CA.cur && !CA.q.length && ball.state !== 'shot') backch(w, Math.random() < (v === 'C' ? 0.4 : 0.15), true); }); }
  else if (d > 1.6 && Math.random() < 0.3) { const w = ['A', 'C', 'D'].find(x => x !== v && !speaking(x) && x !== 'A'); if (w) later(d * rand(0.7, 0.95), () => backch(w, false)); } return d;
}
const later_ = (F, ttl = 7) => { LV.say = { F, t: CA.t, end: CA.t + ttl }; };   // 等場上緩下來再講剛剛那一球

// ---------- 事件 ----------
function pbpReset() { castReset(); resetMoveCall(); Object.assign(PB, { hot: {}, shot: null, sc: false, ibn: 0, last10: false, ball: null }); Object.assign(LV, { used: {}, at: {}, po: null, sf: null, ps: null, say: null, scoreT: CA.t, scoreN: 0, marks: {}, chat: CA.t, dr: null, miss: 0, swing: 0, lead: 0, ft: null, orb: null, ct: null, ms: {}, last: null, opn: {}, btn: {}, bad: {}, leak: [0, 0], sel: [0, 0], rb: null, hh: null, rv: {}, selG: 0, ad: CA.t + 20, hAt: CA.t - 20 }); }
const NAMED1 = (v, k, p, pr, o) => [[k + ':p'], { v, p, pr, pri: 3, ttl: 0.6, ...o }];
// 起跳出手（確定不是假動作了）
function pbpShotUp(p) { const F = LV.sf = factsOf(p); const has = x => F.has(x), A = []; if (S.phase !== 'live') return; const ok = () => LV.sf === F && (ball.holder === p || ball.state === 'shot' && ball.shot && ball.shot.shooter === p && ball.shot.t < 0.35);
  if (has('clocklow') && S.clock > 4) A.push(['late']); if (has('dunk')) A.push(['updunk'], ['nm']); else if (has('heave') || has('deep')) { const own = p.pos.x * S.attack[p.team] < -0.3; A.push([own ? 'upown' : F.d > 12.2 && Math.abs(p.pos.x) < 2.6 ? 'uphalf' : 'updeep'], ['nm', own ? 'upown' : 'updeep'], ['up3far']); } else if (has('three')) { A.push(['up3'], ['nm', 'up3']); if (has('cs')) A.push(['up3cs'], ['up3cs']); if (has('far')) A.push(['up3far'], ['up3far']); if (has('pull')) A.push(['=pull']); }
  else if (has('fade')) A.push(['upfade'], ['n', 'upfade']); else if (has('mid')) { A.push(['upj'], ['nm', 'upj']); if (has('pull')) A.push(['uppull'], ['nm', 'uppull']); } else if (has('hook')) A.push(['uphook'], ['n', 'uphook']); else if (has('float')) A.push(['upfloat'], ['n', 'upfloat']); else if (has('rev')) A.push(['uprev'], ['uplay']); else if (has('lay')) A.push(['uplay'], ['nm', 'uplay'], ['nm']);
  if (A.length) live(A, { p, pri: 3, ttl: 0.14, pr: has('three') ? 0.86 : 0.7, ok, gap: 22, id: 'up', why: [...F].join(' ') });
  if (has('three') && has('open') && F.cd > 2.2 && Math.random() < 0.2) yell('up', 0.6);
}
// 說比數：目前五十二比四十七，台北隊領先五分
function scoreSeq() { const a = S.score[0], b = S.score[1], w = a >= b ? 0 : 1, hi = Math.max(a, b), lo = Math.min(a, b), m = hi - lo, A = []; if (hi > 120) return null; const n = ['#hi:' + hi, '#lo:' + lo]; if (!m) A.push(['even', ...n], [...n, 'even'], ['now', ...n, 'even']); else if (m <= 15) A.push([`=up${m}_t`, ...n], [...n, `=up${m}_t`], ['now', ...n, `=up${m}_t`]); else A.push(['now', ...n], n); return [A, { team: w, gap: 0, must: true }]; }
function statSeq(p, F) { const s = p.st, A = []; if (F && F.three && s.tpm >= 3) A.push(['n', '#tm:' + s.tpm]); if (s.pts >= 8) A.push(['n', '#pt:' + s.pts]); if (F && F.from && F.has('dish') && F.from.st.ast >= 4) A.push([{ p: F.from }, '#as:' + F.from.st.ast]); return A.length ? A : null; }
// 得分
function pbpScore(team, p, pts, sh, andOne, passer) {
  PB.shot = null; if (S.phase === 'ft') return; const oth = 1 - team, d1 = S.score[team] - S.score[oth], d0 = d1 - pts, late = S.quarter >= 4 && S.clock < 1.5 && d0 <= 0 && d1 > 0;
  let F = LV.sf; if (!F || !p || F.p !== p || S.gameT - F.t > 5) { F = p ? factsOf(p) : new Set(); F.p = p; if (sh && sh.cdR > 1.5) F.delete('tight'); else if (sh && sh.cdR < 1.55) for (const x of ['open', 'near3', 'good']) F.delete(x); } F.delete('miss'); F.add('in'); LV.miss = 0; flightInfo(sh, F); const has = x => F.has(x); F.three = pts === 3; if (sh && sh.kind === 'tip') { F.delete('jump'); F.delete('mid'); F.add('put'); } if (F.has('put')) for (const x of ['lay', 'beat', 'help', 'nohelp', 'tight', 'fb']) F.delete(x);
  if (p) { const m = LV.ms[p.name] = Math.max(0, LV.ms[p.name] || 0) + 1; if (m === 3) F.add('streak3'); F.hot = m; if (m >= 2 && p.st.pts >= 10) F.add('hotp'); if (pts === 3 && p.st.tpm >= 3) F.add('n3'); }
  if (p && F.has('open') && (F.has('jump') || F.has('lay'))) { const k = p.name + (F.has('jump') ? pts : 'l'), b = LV.opn[k]; LV.leak[oth]++; if (b && S.gameT - b < 150 && F.has('jump')) F.add('twice'); LV.opn[k] = S.gameT; } if (F.g && F.has('beat')) { const n = LV.btn[F.g.name] = (LV.btn[F.g.name] || 0) + 1; if (n >= 3) F.add('gagain'); } if (F.has('three') && F.has('n3') && !F.has('open')) F.delete('twice');
  if (andOne) F.add('and1'); if (S.quarter >= 4 && S.clock < S.qlen * 0.35) { F.add('late'); if (Math.abs(d1) <= 6) F.add('crunch'); else F.delete('crunch'); } if (d1 === 0) F.add('tie'); if (S.run[team] >= 8) { F.add('run8'); if (S.timeouts[oth] > 0) F.add('canto'); } if (d0 < 0 && d1 > 0 || d0 > 0 && d1 < 0 || d1 === 0) LV.lead++; if (LV.lead >= 4 && Math.abs(d1) <= 3) F.add('swing4');
  LV.scoreN++; const again = LV.last && LV.last.p === p && p && S.gameT - LV.last.t < 60; LV.last = { p, t: S.gameT }; if (has('dunk') || has('and1') || has('buzz') || has('clu') || has('far')) F.add('big');
  if (sh && sh.kind === 'dunk') { LV.afterF = F; return; }   // 灌籃在 pbpDunk 已經喊了
  let A = [], y = null, pri = 6; const cl = p && p.clutched;
  if (late) { A = [['=win3']]; y = 'wow'; } else if (sh && sh.buzzer) { A = [['=buzz'], ['buzz'], ['buzz', 'nx']]; y = 'wow'; } else if (andOne) { A = [['and1'], ['=and1'], ['nx', 'and1']]; y = 'wow'; }
  else if (pts === 3) { A = [['in3'], ['nx', 'in3'], ['in3', 'nx'], ['nm', 'in3'], ['=in3.0'], ['=in3.1']]; if (has('clean')) A.push(['clean', 'nm'], ['=in3.2'], ['nm', 'clean']); if (has('rimmy')) A.push(['rimin2', 'nm']); if (has('bank')) A = [['bank', 'nm'], ['in3']]; if (has('heave')) A = [['farin'], ['farin', 'nx'], ['nx', 'farin'], ['=deep']]; else if (has('far')) A.push(['=deep'], ['=deep']); if (again) A.push(['again', 'in3']); y = 'yes'; }
  else if (has('put')) { A = [['put'], ['nm', 'put'], sh && sh.kind === 'tip' ? ['=tipin'] : ['put', 'nm']]; y = 'yes'; } else if (has('hook')) A = [['hookin'], ['n', 'hookin'], ['=hook']]; else if (has('float')) A = [['floatin'], ['nm', 'floatin'], ['=float']];
  else if (has('lay')) { if (cl) { A = [['=clu']]; y = 'yes'; } else if (has('rev')) A = [['revin'], ['nm', 'revin'], ['=rev']]; else if (has('euro')) A = [['eurin'], ['nm', 'eurin'], ['=euro']]; else { A = [['layin'], ['nm', 'layin'], ['layin', 'n'], ['=lay:p']]; if (has('open')) A.push(['layopen'], ['layopen'], ['=lay.0']); if (has('tight')) A.push(['layhard'], ['nm', 'layhard'], ['=tough']); } if (has('fb')) A.push(['fbin'], ['nm', 'fbin'], ['fbin']); }
  else { A = [['in2'], ['n', 'in2'], ['in2', 'nm'], ['=in2:p'], ['=in2.0']]; if (has('clean')) A.push(['clean'], ['nm', 'clean']); if (has('bank')) A = [['bank'], ['nm', 'bank']]; if (F.rims === 1 && !has('bank')) A.push(['rimin']); if (has('rimmy')) A.push(['rimin2'], ['rimin2', 'n']); if (has('fade')) A.push(['fadein'], ['nm', 'fadein'], ['=fade']); if (has('step')) A.push(['stepin'], ['=step']); if (again) A.push(['again', 'n']); }
  live(A, { p, team, pri, ttl: 1.2, must: true, gap: 26, id: 'in', yell: y, ypr: y === 'wow' ? 1 : 0.6, why: [...F].join(' '), then: afterScore(F, team, d0, d1) });
}
// 進球之後：比分變化 → 來賓講剛剛那一球 → 數據或比數
function afterScore(F, team, d0, d1) {
  const T = [], p = F.p, chg = d1 === 0 || d0 < 0 && d1 > 0; if (d1 === 0) T.push(() => live([['tie'], ['=tie']], { pri: 4, ttl: 2, must: true, gap: 5 })); else if (d0 < 0 && d1 > 0) T.push(() => live([['t:over'], ['=lead_t']], { team, pri: 4, ttl: 2, must: true, gap: 5 })); else if (S.run[team] >= 8 && LV.runN !== S.run[team] && S.score[team] <= 120) { LV.runN = S.run[team]; const r = S.run[team]; T.push(() => live([['#rn:' + r], ['=run_t']], { team, pri: 4, ttl: 2, gap: 60 })); }
  else if (d1 >= 10 && d0 < 10 && CA.t - (LV.ten || -99) > 90) { LV.ten = CA.t; T.push(() => live([['=ten_t']], { team, pri: 4, ttl: 2 })); } else if (F.hot === 4) T.push(() => live([['st4'], ['n', 'st4']], { p, pri: 4, ttl: 2, gap: 200 })); else if (F.hot === 3) T.push(() => live([['st3'], ['n', 'st3']], { p, pri: 4, ttl: 2, gap: 120 }));
  T.push(() => { const st = p && !chg && Math.random() < 0.34 && statSeq(p, F); if (F.has('in') && Math.random() < (st ? 0.45 : 0.72) && talkFact(F)) return; if (st && live(st, { p, pri: 2.5, ttl: 2.5, gap: 20, ok: () => S.phase !== 'live' || !S.fc })) return; later_(F, 6); }); return T;
}
// 先看有沒有整段的三人對話符合這一球，沒有就單句
const EVT = [['ankle', 'aank'], ['and1', 'aand1'], ['clu', 'aclu'], ['oop', 'aoop'], ['dunk', 'adunk'], ['three', 'a3'], ['lay', 'alay'], ['mid', 'amid'], ['blk', 'ablk'], ['stl', 'astl'], ['oreb', 'aoreb'], ['foul', 'afoul']];
const farOnly = F => { if (F && F.has('heave')) for (const x of ['open', 'good', 'help', 'dish', 'gpass', 'draw', 'cs', 'set', 'pull', 'step', 'early', 'fb', 'mine', 'short', 'long', 'side', 'inout', 'rimmy', 'tight', 'cold3', 'near2', 'clean', 'tired']) F.delete(x); return F; };
function talkFact(F) { farOnly(F); if (Math.random() < (negShot(F) ? 0.5 : 0.36)) { TKF = F; if (F.has('miss')) { if (talk('amiss', { pri: 2, gap: 2400, max: 6.5 })) { LV.factT = CA.t + 5; return true; } } else for (const [t, c] of EVT) if (F.has(t) && talk(c, { pri: 2, gap: 2400, max: 6.5 })) { LV.factT = CA.t + 5; return true; } } return factLine(F, { max: 4.2 }); }
let TKF = null;
function pbpDunk(p, made, oop) {
  PB.shot = null; let F = LV.sf; if (!F || F.p !== p || S.gameT - F.t > 5) F = factsOf(p); F.add('dunk'); if (oop) F.add('oop'); const has = x => F.has(x);
  if (!made) { F.add('miss'); LV.ms[p.name] = 0; live([['=dmiss'], ['dmiss'], ['nm', 'dmiss']], { p, pri: 5, ttl: 0.8, must: true, yell: 'no', then: [() => later_(F, 6)] }); return; }
  const g = nearestOpp(p), post = g[0] && g[1] < 1.0 && (airborne(g[0]) || g[1] < 0.7) && rimRel(p, g[0])[0] > -0.2, st = p.dunk && VVAR['d_' + p.dunk.style] ? '=d_' + p.dunk.style : null; if (post) { F.add('poster'); if (airborne(g[0])) F.add('jumped'); } F.add('in');
  const A = oop ? [['=oop'], ['oop'], ['oop', 'nx'], ['nx', 'oop']] : post ? [['=dposter'], ['nx', '=dposter'], ['poster'], ['nx', 'poster']] : [['dunk'], ['nx', 'dunk'], ['dunk', 'nx']]; if (st && !oop) A.push([st], ['nx', st]); if (has('fb') && !oop && !post) A.push(['dunkfb'], ['dunkfb', 'nx']); const t = p.team;
  live(A, { p, pri: 6, ttl: 0.8, must: true, gap: 40, yell: 'wow', ypr: 1, id: 'in', why: [...F].join(' '), then: [() => { const f = LV.afterF && LV.afterF.p === p ? LV.afterF : F, d1 = S.score[t] - S.score[1 - t]; for (const x of afterScore(f, t, d1 - 2, d1)) x(); }] });
}
function pbpBlock(q) {
  const sp = ball.shot && ball.shot.shooter || (LV.sf && LV.sf.p); faceEvent('block', q, { on: ball.shot && ball.shot.shooter }); PB.shot = null; const F = new Set(['blk']); F.p = q; if (LV.sf) F.add(LV.sf.has('jump') ? 'jumpb' : 'inb'); if (speedOf(q) < 2.4) F.add('still'); if (sp) { const r = rimRel(sp, q); LV.ms[sp.name] = 0; if (r[0] < 0 && hyp(q.vel.x, q.vel.z) > 1.5) F.add('chase'); else if (hyp(q.pos.x - basketX(sp.team), q.pos.z) < 1.9) F.add('rim'); }
  live([['nx', 'blk'], ['blk', 'nx'], ['=blk.0'], ['=blk.1'], ['=blk.2'], ['blk']], { p: q, pri: 6, ttl: 0.6, must: true, gap: 60, yell: 'wow', ypr: 0.8, id: 'blk', then: [() => { if (S.phase === 'live') F.add('inplay'); if (!talkFact(F)) later_(F, 6); }] });
}
function pbpSteal(q, pass, h=ball.holder) {
  faceEvent('steal', q, { on: ball.pass ? ball.pass.from : h }); const F = new Set(['stl', pass ? 'lane' : 'poke']); F.p = q; { const c = F.h = pass ? (ball.pass && ball.pass.from) || (LV.ps && LV.ps.from) : h; if (c) { if (pass && LV.ps && hyp(LV.ps.x - q.pos.x, LV.ps.z - q.pos.z) > 8.5) F.add('longp'); if (c.st.tov >= 3) F.add('tov3'); const a = S.stats[c.team].tov, b = S.stats[1 - c.team].tov; if (a >= 7 && a >= b + 2) F.add('teamtov'); if (LV.po && LV.po.team === c.team && S.gameT - LV.po.t0 < 8 && S.shotClock > 13) F.add('early'); } } if (!pass && h && guardOf(h) !== q) F.add('dig'); if (h && opp(h).filter(o => !downed(o) && hyp(o.pos.x - h.pos.x, o.pos.z - h.pos.z) < 2.3).length >= 2) F.add('crowd2');
  live(pass ? [['cut', 'nm'], ['nm', 'cut'], ['cut'], ['=int']] : [['poke', 'nm'], ['nm', 'poke'], ['=stl:p'], ['=stl.0'], ['poke']], { p: q, pri: 5, ttl: 0.6, must: true, gap: 50, id: 'stl', then: [() => later_(F, 5)] });
}
// 高球拋上去沒接到
function pbpLobMiss(p, cov) { const F = new Set(cov ? ['lobx', 'cov'] : ['lobx']); F.p = p; live([['lobx']], { p, pri: 4, ttl: 0.6, must: true, gap: 20, id: 'lobx', then: [() => later_(F, 5)] }); }
function pbpRebound(p, off) {
  if (PB.shot) pbpMiss(); const F = LV.sf && LV.sf.has('miss') && S.gameT - LV.sf.t < 7 ? LV.sf : null; if (off) LV.orb = { p, t: S.gameT }; LV.rb = { p, t: S.gameT }; const G_ = new Set([off ? 'oreb' : 'dreb']); if (off && !(p.boxedT > 0)) G_.add('nobox'); G_.p = p; if (off && F && F.has('miss')) G_.add('second'); if (!off && F && F.has('tight') && !F.has('open')) G_.add('wastight'); if (p.role >= 3) G_.add('big');
  live(off ? [['n', 'oreb'], ['nm', 'oreb'], ['oreb', 'n'], ['=oreb:p']] : [['reb'], ['=reb:p'], ['=reb:p'], ['=reb.1'], ['n', 'reb']], { p, pri: 4, ttl: 0.85, pr: off ? 0.95 : 0.6, gap: 30, id: off ? 'oreb' : 'reb', ok: () => ball.holder === p });
  if (p.st.reb >= 7 && p.st.reb !== LV.rbN && Math.random() < 0.5) { LV.rbN = p.st.reb; live([['n', '#rb:' + p.st.reb]], { p, pri: 2, ttl: 3.5, gap: 60, ok: () => S.phase === 'live' && lull() > 1.5 }); }
  later_(F && (negShot(F) || Math.random() < 0.6) ? F : off || G_.has('wastight') || Math.random() < 0.3 ? G_ : F, 6);
}
function pbpMiss() {
  const q = PB.shot, p = q.shooter; q.said = true; PB.shot = null; faceEvent(q.kind === 'ft' ? 'ft' : 'miss', p, { made: false }); if (q.kind === 'ft') { ftCall(false); return; }
  let F = LV.sf; if (!F || F.p !== p || S.gameT - F.t > 5) { F = factsOf(p); if (q.cdR > 1.5) F.delete('tight'); else if (q.cdR < 1.55) for (const x of ['open', 'near3', 'good']) F.delete(x); /* 沒記到起手那一刻：防守多近看球離手的時候，不是看落地之後 */ } F.add('miss'); flightInfo(q, F); LV.miss++; const m = LV.ms[p.name] = Math.min(0, LV.ms[p.name] || 0) - 1; if (m <= -3) F.add('cold3'); if (m <= -5) F.add('cold5'); if (negShot(F)) { LV.sel[p.team]++; LV.selG = (LV.selG || 0) + 1; const b = LV.bad[p.name] = LV.bad[p.name] || { n: 0, w: 0, b: 0 }; if (++b.n >= 2) F.add('again'); if (F.has('waste') && ++b.w >= 2) F.add('waste2'); if (F.has('bettermate') && ++b.b >= 2) F.add('blind2'); later_(F, 9); } const lay = q.kind === 'layup' || q.kind === 'tip', A = []; let y = null;
  if ((F.has('heave') || F.has('deep')) && F.rims === 0) { F.add('air'); F.delete('range'); A.push(['farno'], ['farno']); } else if (F.rims === 0 && !F.has('bank')) { F.add('air'); if (!lay) A.push(['=air'], ['air']); else A.push(['laymiss']); } else if (F.rims >= 3) { F.add('inout'); A.push(['inout'], ['inout']); } else if (!lay && F.lip < -0.5) { F.add('short'); A.push(['short'], ['short']); } else if (!lay && F.lip > 0.5 && !F.has('bank')) { F.add('long'); A.push(['long'], ['long']); } else if (!lay && F.lip != null && Math.abs(F.lip) < 0.35 && !F.has('bank')) { F.add('side'); A.push(['side']); }
  if (lay) A.push(['laymiss'], ['laymiss'], ['rimout']); else if (!F.has('air')) A.push(['rimout'], ['rimout'], ['rimout'], ['=miss.0'], ['=miss.1'], ['=miss.3']); if (S.clutch || F.has('open') && F.three) y = 'no';
  live(A, { p, pri: 5, ttl: 0.45, gap: 18, must: S.clutch, pr: 0.92, id: 'miss', yell: y, ypr: 0.4, why: [...F].join(' ') });
}
// 罰球：第幾罰、進了沒、兩罰合起來怎樣
function ftCall(made) {
  const f = S.ft; if (!f) return; const L = LV.ft && LV.ft.f === f ? LV.ft : LV.ft = { f, r: [] }; L.r.push(made); const k = L.r.length, last = k >= f.n, in_ = L.r.filter(x => x).length, A = []; if (f.n === 2 && last) A.push(...(in_ === 2 ? [['ftall'], ['ft2in']] : in_ === 0 ? [['ftnone']] : [['ftsplit'], [made ? 'ft2in' : 'ft2no']])); else if (f.n > 1) A.push([k === 1 ? made ? 'ft1in' : 'ft1no' : made ? 'ftin' : 'ftno'], [made ? 'ftin' : 'ftno']); else A.push([made ? 'ftin' : 'ftno'], [made ? '=ftin' : '=ftout']);
  live(A, { pri: 5, ttl: 1.4, gap: 8, must: true, ins: true, id: 'ft', yell: made ? null : 'no', ypr: 0.2 }); if (f.n === 2 && last && Math.random() < 0.5) { const F = new Set([in_ === 2 ? 'ftall' : in_ ? 'ftsplit' : 'ftnone']); F.p = f.shooter; later_(F, 5); } if (made) LV.scoreN += 0.5;
}
function pbpFtStart(sh, n) { live(n === 1 ? [['n', 'one'], ['=ft1']] : n === 2 ? [['n', 'two'], ['=ft2'], ['two']] : [['n', 'three'], ['=ft3']], { p: sh, pri: 3, ttl: 3, must: true, gap: 20, then: [() => { if (Math.random() < 0.5) return; const s = sh.team ? 1 : 0; talk('ft', { pr: 0.7, pri: 2, gap: 2400, ok: () => S.phase === 'ft', max: 9 }); }] }); }
function pbpFoul(def, kind, bonus) {
  const pf = def.st.pf, off = ball.holder || ball.shot && ball.shot.shooter || LV.sf && LV.sf.p, intent = kind === 'reach' && foulNow(def.team), F = new Set(['foul', kind === 'loose' ? 'looseb' : kind]); F.p = def; if (kind === 'shoot' && off && guardOf(off) !== def) F.add('helper'); if (kind === 'shoot' && off) { if (distB(off) < 3.4) F.add('inf'); if (LV.sf && LV.sf.p === off && LV.sf.has('three') || ball.shot && ball.shot.three) F.add('three'); } if (pf === 4) F.add('f4'); if (pf === 3 && S.quarter <= 2) F.add('f3half'); if (kind === 'reach') F.add(bonus ? 'bonus' : 'nobonus'); if ((kind === 'shoot' || kind === 'reach') && S.shotClock < 5 && S.shotClock > 0.1 && S.clock > 8 && !intent) F.add('clk5'); if (kind === 'shoot' && LV.sf && LV.sf.p === off && LV.sf.has('jump') && !F.has('inf') && !F.has('three')) F.add('jumper'); if (kind === 'shoot' || bonus) F.add('fts'); if (pf === 2 && S.quarter <= 2) F.add('ontwo'); if (intent) { F.delete('reach'); F.add('intent'); }
  const tf = S.teamFouls[def.team], A = intent ? [['ifoul']] : { shoot: [['sfoul'], ['=fshot.0'], ['=fshot.1']], charge: [['=chg'], ['=foff']], reach: [['reach'], ['n', 'reach'], ['=freach']], loose: [['=floose']], block: [['=fblock']] }[kind] || [['foul']];
  live(A, { p: def, pri: kind === 'shoot' && ball.state === 'shot' ? 4 : 5, ttl: 1.2, must: true, gap: 25, id: 'foul', then: [() => {
    if (pf >= 6) cast(['f6'], { pri: 4, ttl: 2 }); else live(pf >= 3 ? [['n', 'f' + pf]] : [['n', 'foul']], { p: def, pri: 4, ttl: 1.6, gap: 20, must: pf >= 4, pr: 0.9, then: [() => { if (bonus) { cast(['bonus'], { pri: 3, ttl: 3 }); return; } if (tf === 4 && S.quarter<=4 && kind !== 'charge' && Math.random() < 0.7) { live([['tf4']], { pri: 3, ttl: 2, gap: 100 }); return; } if (Math.random() < 0.6) { if (pf >= 4 && talk('af5', { pri: 2, gap: 2400 })) return; talkFact(F); } }] }); }] });
}
function pbpOut(team, passed) { LV.outD = passed && ball.pass && ball.pass.to ? hyp(ball.pass.to.pos.x - ball.pos.x, ball.pass.to.pos.z - ball.pos.z) : 9; live(passed ? [['away', '=ball_t'], ['=out', '=ball_t'], ['=out', 't:tball']] : [['=out', '=ball_t'], ['=out', 't:tball'], ['t:tball']], { team, pri: 5, ttl: 1.2, must: true, gap: 12, id: 'out', then: [() => { if (passed && Math.random() < 0.7) factLine(new Set(['tovout', LV.outD > 3 ? 'nobody' : LV.outD < 1.8 ? 'close2' : 'x'])); else if (Math.random() < 0.5) chatter(['dead']); }] }); }
function pbpViolation(t) {
  const k = /24/.test(t) ? 'v24' : /8 秒/.test(t) ? 'v8' : /回場/.test(t) ? 'vback' : /背身/.test(t) ? 'v5p' : /3 秒/.test(t) ? 'v3' : /5 秒/.test(t) ? 'v5' : /罰球/.test(t) ? 'vft' : 'vtrav', team = 1 - Math.max(0, S.poss);
  const cul = ball.holder; live([['=' + k, '=ball_t'], ['=' + k], ['=' + k, 't:tball']], { team, pri: 5, ttl: 1.2, must: true, gap: 0, id: 'viol', then: [() => { if (k === 'v24') { const po = LV.po, F = new Set(['tov24']); F.add(po && (po.np >= 3 || po.nd >= 1 && po.np >= 1) ? 'forced' : po && po.np === 0 ? 'idle' : 'mixed'); if (po && po.np === 0) F.add('stuck'); F.h = cul; factLine(F); } else { const F = new Set(['viol', k]); F.h = cul; if (k === 'v5' && !/發球/.test(t)) F.delete('v5'); factLine(F); } }] });
}
function pbpSub(o, i, first) { live(first ? [['subs', { p: i }, 'subin'], ['=sub_t', { p: i }, 'subin']] : [[{ p: i }, 'subin']], { team: i.team, pri: 2, ttl: 5, gap: 0, pr: 0.8, then: Math.random() < 0.4 ? [() => live([[{ p: o }, 'suboff']], { pri: 2, ttl: 1.5, gap: 0 })] : null }); }
// 接到傳球：喊名字；位置、分球、轉移、回傳都要真的是那樣才講
function pbpCatch(p, cd) {
  const ps = LV.ps, from = ps && ps.to === p ? ps : null, d = distB(p), g = guardOf(p), po = LV.po, r = regionOf(p), three = isThreeSpot(p.pos.x, p.pos.z, p.team); LV.ct = { p, t: S.gameT, off: g ? hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z) : 0, in: !!(g && distB(g, p.team) < Math.min(5.2, distB(p) - 1.5)) }; if (po) { po.np++; po.perim = three && from && from.d > 6 ? po.perim + 1 : 0; }
  if (!S.fc || S.poss !== p.team) return; const ok = () => ball.holder === p && !p.action && S.gameT - p.catchT < 0.9, back = from && LV.lastFrom === p && LV.lastTo === from.from; if (from) { LV.lastFrom = from.from; LV.lastTo = p; } const A = []; let pri = 1, pr = 0.34;   // 不是每一次傳球都要喊名字：朋友看球不會這樣講話
  if (from && from.d < 4.4 && three) { A.push(['kick', 'n'], ['kick'], ['kick', 'n']); if (r === 'corner') A.push(['n', 'corner']); pri = 2; pr = 0.5; } else if (from && from.d > 5.5 && d < 3.1) { A.push(['feed', 'n'], ['feed'], ['n', 'low']); pri = 2; pr = 0.55; } else if (from && hyp(from.x - p.pos.x, from.z - p.pos.z) > 9.5) A.push(['skip', 'n'], ['skip']); else { A.push(['n']); if (r) A.push(['n', r], ['n', r]); if (back) A.push(['back'], ['back', 'n']); if (po && po.perim >= 3) A.push(['=swing.0']); if (from && from.d < 5.5 && d > 6) A.push(['=swing.2']); }
  if (three && cd > 2.7 && d < 8.4) { A.length = 0; A.push(['open3'], ['n', 'open3'], ['open3', 'n'], ['=open3']); pri = 2; pr = 0.6; } live(A, { p, pri, ttl: 0.22, pr, ok, gap: 20, id: 'pass' });
}

// ---------- 運球招式（要真的甩開或做完才喊） ----------
let moveRead = null, seenLayup = null, moveFinish = null;
function resetMoveCall() { moveRead = seenLayup = moveFinish = null; }
function pbpMove(p, kind) { resetMoveCall(); if (S.phase === 'live' && ball.holder === p) moveRead = watchMove(p, guardOf(p), kind, basketX(p.team)); }
function calledFinish(sh, key) { return !!sh && moveFinish?.shot === sh && moveFinish.key === key; }
const MVQ = { xover: 'cross', cross: 'cross', legs: 'legs', behind: 'behind', spin: 'spin', hesi: 'hesi', stepb: 'stepb', shook: 'shook' };
function checkMoveCall(dt) {
  if (S.phase !== 'live') { resetMoveCall(); return; } if (S.paused) return; const h = ball.state === 'held' ? ball.holder : null;
  if (moveFinish) { const f = moveFinish; if (ball.state === 'shot' && ball.shot?.shooter === f.p) f.shot ??= ball.shot; else if (h !== f.p || f.shot || (f.left -= dt) <= 0 || (f.key === 'euro' && (h.act !== f.act || h.clutched))) moveFinish = null; }
  if (h?.action === 'layup' && h.act && h.act !== seenLayup) { seenLayup = h.act; const euro = h.act.name === 'gl2' || h.act.c?.j?.bs === 'gl2'; moveRead = euro ? watchMove(h, guardOf(h), 'euro', basketX(h.team)) : null; }
  if (!moveRead) return; const mc = moveRead; let key = readMoveCall(mc, h, dt); if (key === null) return; moveRead = null; if (!key) return; if (key === 'stepb' || key === 'euro') moveFinish = { key, p: h, act: h.act, left: 1.1 }; if (key === 'euro') return; if (key === 'dream' && S.gameT >= h.wantDrop && S.gameT - h.wantDrop < 1.8) key = 'dropm';
  const big = key === 'shook' || key === 'dream' || key === 'dropm', q = MVQ[key]; live([['=' + key], ...(q ? [[q], ['nm', q], [q]] : [])], { p: h, moveCall: mc, pri: big ? 3 : 2, ttl: 0.28, pr: big ? 0.8 : 0.5, cd: 4, cdk: 'mv', gap: 40, id: 'move' });
}

// ---------- 聊天：有前提的對話，前提真的成立才聊 ----------
const paintOpen = h => !teams[h.team].some(q => q !== h && distB(q) < 3.4) && opp(h).filter(q => distB(q, h.team) < 3).length < 2, sagN = h => opp(h).filter(q => { const m = manOf(q); return m && m !== h && isThreeSpot(m.pos.x, m.pos.z, m.team) && hyp(q.pos.x - m.pos.x, q.pos.z - m.pos.z) > 2.6; }).length, pace = () => LV.pace && LV.pace.length >= 4 ? LV.pace.reduce((a, b) => a + b, 0) / LV.pace.length : 12, anyScr = () => S.screen[0] || S.screen[1], F_ = x => TKF && TKF.has(x);
const homeTwo = () => S.clubs[0] + S.clubs[1] === 1, withClub = c => S.clubs.includes(c);
const TOK = { pre1: homeTwo, pre2: homeTwo, pre3: homeTwo, preh1: () => withClub(2), preh2: () => withClub(2), prej1: () => withClub(3), prej2: () => withClub(3), pren1: () => withClub(4), pren2: () => withClub(4), prey1: () => withClub(5), prey2: () => withClub(5), g1: h => paintOpen(h), g2: () => players.some(p => S.gameT - (p.swAt ?? -9) < 4 && p.team !== S.poss), g5: () => pace() < 9, g6: h => sagN(h) >= 1 && teams[h.team].some(q => q !== h && regionOf(q) === 'corner'), g8: () => S.quarter >= 2, g9: () => S.chantT > 0 || S.chant, g10: () => false, g11: h => sagN(h) >= 2, g12: () => false, g13: () => S.fc && S.shotClock > 8, g14: () => !anyScr(), g15: () => pace() > 14, g16: () => LV.po && LV.po.np >= 3, ea2: () => (S.stats[0].fgm + S.stats[1].fgm) < 6, cl2: () => S.quarter >= 4, cl3: () => S.quarter >= 4, ru2: () => S.stats[0].stl + S.stats[1].stl > 1, co1: () => LV.miss >= 4, co2: () => LV.miss >= 4,
  pn1: () => false, pn2: () => anyScr() && anyScr().stage === 'hold', po1: h => !!h.post, po2: h => !!h.post, zo1: () => LV.zoneT && CA.t - LV.zoneT < 25, a3a: () => F_('cs') && F_('set') && F_('clean'), a3b: () => F_('range') && TKF.cd > 1.1 && TKF.cd < 2.3, a3c: () => F_('streak3') || TKF && TKF.hot >= 2, a3d: () => F_('n3'), amb: () => F_('pull'), ama: () => !F_('put') && !F_('bad'), ala: () => F_('beat') && F_('nohelp'), alb: () => F_('euro') || F_('spin'), alc: () => F_('help') && F_('beat'), adc: () => F_('nohelp') && !F_('poster'), aka: () => true, akb: () => F_('chase'), asa: () => F_('lane'), asb: () => F_('poke'), ata: () => F_('lane'), axa: () => F_('short') && F_('range') && TKF.rims > 0, axb: () => F_('good'), afa: () => F_('reach') || F_('shoot'), afb: () => F_('reach'), afd: () => TKF && TKF.p && TKF.p.st.pf >= 4, fta: () => S.ft && S.ft.team === 1, dea: () => S.timeouts[0] + S.timeouts[1] < 14, q1a: () => pace() < 9, rdb: () => false, r3a: () => S.highlight && S.highlight.clean, rla: () => S.highlight && S.highlight.clu, an2: () => false, an1: () => F_('good') && (F_('early') || F_('fb')), br1: () => false, toa: () => false, ara: () => F_('nobox'), la1: () => players.filter(p => p.sta < 0.5).length >= 3, an3: () => !F_('tight') && !F_('tired'), ana: () => F_('tight'), xc1: () => F_('waste'), xc2: () => F_('hasty') && F_('nofront'), xc3: () => F_('heave') && F_('air'), xc4: () => F_('fromreb') && F_('waste'), xb1: () => F_('bettermate'), xt1: () => F_('bad') && F_('tight') && F_('early'), xl1: () => F_('lay') && F_('open'), xk1: () => F_('cold3'), xs1: () => F_('lane'), xs2: () => F_('tov3'), xd1: () => F_('beat') && F_('nohelp'), xd2: () => F_('fb') && F_('open') && F_('norim'), xd3: () => F_('twice'), xo1: () => F_('second'), xf1: () => F_('fts') && (F_('three') || F_('bonus') || F_('clk5')),
  xq0: () => { const t = S.score[0] < S.score[1] ? 0 : 1; return Math.abs(S.score[0] - S.score[1]) >= 5 && LV.leak[t] >= 3 && S.stats[t].tov >= 3; }, xq1: () => LV.selG >= 4, xq2: () => S.stats[0].tov >= 4 && S.stats[1].tov >= 4 && LV.leak[0] + LV.leak[1] >= 6, xq3: () => S.stats[0].tov + S.stats[1].tov >= 12, xe1: () => { const t = S.score[0] < S.score[1] ? 0 : 1; return S.stats[t].tov > S.stats[1 - t].tov && S.stats[t].reb < S.stats[1 - t].reb; } };
const talkOK = (d, h) => { const f = TOK[d.id]; if (!f) return true; try { const q = h || ball.holder || players[0]; return !!f(q); } catch (e) { return false; } };
function chatter(ctx, o = {}) { const h = ball.holder; if (CA.t - LV.chat < (o.min ?? 0) || !talk(ctx, { pri: 0, gap: 2400, ...o })) return false; LV.chat = CA.t + 4; return true; }

// ---------- 每一格 ----------
function liveTrack(dt) {
  const h = ball.holder; if (ball.state === 'pass' && ball.pass && ball.pass !== LV.psO) { const q = LV.psO = ball.pass; LV.ps = { from: q.from, to: q.to, t: S.gameT, d: distB(q.from), x: q.from.pos.x, z: q.from.pos.z, lob: q.lob, crowd: opp(q.from).filter(o => !downed(o) && hyp(o.pos.x - q.from.pos.x, o.pos.z - q.from.pos.z) < 2.3).length, cut: q.to.cutting > 0 || speedOf(q.to) > 3 && distB(q.to) < 4.5 }; }
  if (h && S.phase === 'live' && (!LV.po || LV.po.team !== h.team)) { if (LV.po) { (LV.pace = LV.pace || []).push(clamp(S.gameT - LV.po.t0, 2, 26)); if (LV.pace.length > 6) LV.pace.shift(); } LV.po = { team: h.team, t0: S.gameT, np: 0, perim: 0, dr: 0 }; LV.dr = null; LV.lastFrom = LV.lastTo = null; }
  if (h && (!LV.hh || LV.hh.p !== h)) LV.hh = { p: h, t: S.gameT };
  for (let t = 0; t < 2; t++) { if (LV.def && LV.def[t] !== S.defense[t] && S.defense[t] === 'zone') LV.zoneT = CA.t; } LV.def = S.defense.slice();
}
function pbpTick(dt) {
  if (S.phase !== 'live') resetMoveCall(); liveTrack(dt); castTick(dt); const on = S.phase === 'live'; if (S.paused || !(on || S.phase === 'ft' || S.phase === 'dead' || S.phase === 'inbound')) { PB.shot = null; LV.say = null; return; }
  const sh = ball.shot; if (sh && sh !== PB.shot && ball.state === 'shot' && !ball.missed && sh.kind !== 'dunk' && !sh.said) { PB.shot = sh; if (sh.shooter) sh.cdR = nearestOpp(sh.shooter)[1]; const F = LV.sf; if (F && F.p === sh.shooter && F.cdR == null) { const c = F.cdR = nearestOpp(sh.shooter)[1]; if (c < 1.55) for (const x of ['open', 'near3', 'good']) F.delete(x); if (c < 1.05) F.add('tight'); else if (c > 1.5) F.delete('tight'); if (c < 1.5 && !F.has('heave') && F.k === 'jump' && F.ev < 0.8 && !F.has('clocklow')) F.add('bad'); } }   // 有沒有空檔看球離手的那一刻：起手時沒人，出手時可能已經被封到了
  if (PB.shot && (S.pendingFT || S.phase !== 'live' && S.phase !== 'ft') && PB.shot.kind !== 'ft') { PB.shot.said = true; PB.shot = null; }
  if (PB.shot && ball.pos.y < RIM_H - 0.22 && (ball.vel.y < 0 || ball.state === 'held') && (ball.missed || ball.state !== 'shot') && S.phase !== 'dead') pbpMiss();
  const q = !CA.cur && !CA.q.length && !anyone() && !(TK.d && !TK.until), idle = CA.t - CA.free;
  // 剛剛那一球的短評：等場上緩下來再講
  if (LV.say && CA.t > LV.say.end) LV.say = null; if (LV.say && q && idle > 0.25 && lull() > (negShot(LV.say.F) ? 1.5 : 2.3) && CA.t - (LV.factT || -9) > 5) { const F = LV.say.F; LV.say = null; if (!F || !talkFact(F)) LV.quiet = CA.t; }
  if (S.phase === 'dead' || S.phase === 'inbound') { if (q && idle > 0.9 && S.phase === 'inbound') liveRead(); return; }
  if (!on) return; const h = ball.holder;
  // 時間
  { const c = S.clock, M = [[360, 'm6'], [300, 'm5'], [240, 'm4'], [180, 'm3'], [120, 'm2'], [60, 'm1']], id = S.quarter + ':'; for (const [m, k] of M) if (c <= m && c > m - 6 && S.qlen > m + 20 && !LV.marks[id + m]) { if (q && idle > 0.3 && lull() > 1.4) { LV.marks[id + m] = 1; live([[k]], { pri: 2, ttl: 1, gap: 0, must: true }); } } else if (c <= m - 6) LV.marks[id + m] = 1;
    if (c <= 30.5 && c > 26 && !LV.marks[id + 's']) { LV.marks[id + 's'] = 1; live([['s30']], { pri: 4, ttl: 1.2, gap: 0, must: true }); } if (S.quarter >= 4 && c < 10.6 && c > 7 && !LV.marks[id + 't'] && Math.abs(S.score[0] - S.score[1]) <= 6) { LV.marks[id + 't'] = 1; live([['s10'], ['=last10']], { pri: 4, ttl: 1.2, gap: 0, must: true }); } }
  if (S.shotClock < 5.3 && S.shotClock > 4.2 && S.clock > 7 && ball.state === 'held') { if (!PB.sc) { PB.sc = true; live([['sc'], ['=sc5']], { pri: 3, ttl: 0.5, pr: 0.8, gap: 30 }); } } else if (S.shotClock > 8) PB.sc = false;
  if (!h) return; const s = S.attack[h.team], v = speedOf(h), d = distB(h), u = h.pos.x * s, bx = basketX(h.team), into = ((bx - h.pos.x) * h.vel.x - h.pos.z * h.vel.z) / Math.max(0.1, d), g = guardOf(h), G = g ? rimRel(h, g) : [9, 9, 9], mine = () => ball.holder === h && !h.action;
  if (h !== PB.ball) { PB.ball = h; PB.pu = u; LV.dr = null; }
  if (h.drib && PB.pu < 0 && u >= 0) { const back = opp(h).filter(o => o.pos.x * s > u + 0.5 && !downed(o)).length; if (v > 4.6 && back <= 2) live([['push'], ['nm', 'push'], ['=fast.0'], back ? ['nm', 'push'] : ['=fast.1']], { p: h, pri: 3, ttl: 0.4, pr: 0.9, cd: 8, cdk: 'fb', gap: 40, ok: mine }); else if (!(q && idle > 0.3 && liveRead())) live([['n', 'half'], ['half'], ['t:atk']], { p: h, team: h.team, pri: 1, ttl: 0.5, pr: 0.3, gap: 45, ok: mine }); } PB.pu = u;
  // 切入：起步、過了、有人補、停下來
  if (h.drib && !h.post && !h.action && u > 2 && d < 7.8 && d > 2.4 && v > 3.4 && into > 0.78 * v) { if (!LV.dr) { LV.dr = { t: S.gameT, b: 0, h: 0, d }; if (LV.po) LV.po.nd = (LV.po.nd || 0) + 1; live([['nm', 'drive'], ['drive'], ['=drive:p'], ['n', 'drive']], { p: h, pri: 2, ttl: 0.25, pr: 0.8, gap: 24, ok: () => mine() && speedOf(h) > 2, id: 'drive' }); } else if (!LV.dr.b && G[0] < 0 && G[2] > 0.7 && d > 2.6) { LV.dr.b = 1; live([['beat'], ['nm', 'beat']], { p: h, pri: 2, ttl: 0.3, pr: 0.6, gap: 35, ok: () => ball.holder === h, id: 'beat' }); } else if (!LV.dr.h && opp(h).some(o => { if (o === g || downed(o)) return false; const r = rimRel(h, o); return r[0] > 0.3 && r[0] < 1.9 && Math.abs(r[1]) < 0.9; })) { LV.dr.h = 1; live([['help']], { pri: 2, ttl: 0.25, pr: 0.35, gap: 60, ok: mine, id: 'help' }); } }
  else if (LV.dr && !h.action && ball.state === 'held' && v < 1.3 && d > 3.2 && S.gameT - LV.dr.t > 0.7) { LV.dr = null; live([['stop'], ['n', 'stop']], { p: h, pri: 1, ttl: 0.5, pr: 0.45, gap: 60, ok: () => mine() && speedOf(h) < 1.8, id: 'stop' }); } else if (LV.dr && S.gameT - LV.dr.t > 3) LV.dr = null;
  if (h.post && h.post.t > 0.35 && !h._ps) { h._ps = 1; live([['n', 'post'], ['post'], ['=post']], { p: h, pri: 2, ttl: 0.6, pr: 0.7, gap: 40, ok: () => !!h.post }); } else if (!h.post) h._ps = 0;
  { const T = S.trap; if (T && T !== LV.trp && T.on === h && hyp(T.q.pos.x - h.pos.x, T.q.pos.z - h.pos.z) < 1.9) { LV.trp = T; const F = new Set(['trap']); F.p = h; live([['trap']], { p: h, pri: 3, ttl: 0.5, gap: 18, ok: () => S.trap === T, then: [() => later_(F, 6)] }); } }
  { const c = S.screen[h.team]; if (c && c !== LV.scr && c.stage === 'hold' && c.handler === h) { LV.scr = c; live([[{ p: c.screener }, 'screen'], ['pnrq'], [{ p: c.screener }, 'screen'], ['n', 'pnrq'], ['=pnr']], { p: h, pri: 1, ttl: 0.35, pr: 0.2, gap: 70, ok: () => S.screen[h.team] === c }); } else if (c && c.stage === 'roll' && c !== LV.rol && speedOf(c.screener) > 2.6) { LV.rol = c; live([[{ p: c.screener }, 'roll']], { pri: 1, ttl: 0.3, pr: 0.2, gap: 80, ok: () => S.screen[h.team] === c }); } }
  if (q && idle > 0.45 && S.shotClock > 7 && !(S.clutch && S.clock < 25)) quietTime(h, g, d, v);
}
// 比數、數據：每進幾球報一次，在推進或發球的時候講
function liveRead() { if (LV.scoreN < 2.5 || CA.t - LV.scoreT < 26 || S.score[0] + S.score[1] < 6) return false; const r = scoreSeq(); if (!r) return false; LV.scoreN = 0; LV.scoreT = CA.t; live(r[0], { ...r[1], pri: 2, ttl: 0.8, id: 'score' }); return true; }
// 場上沒大事的時候：先看有沒有真的值得講的（防守在針對他、陣式、體力），再來才是聊天；都沒有就安靜，讓球場的聲音出來
function quietTime(h, g, d, v) {
  if ((LV.qt || 0) > CA.t || lull() < 1.8) return; LV.qt = CA.t + rand(1.4, 2.8); const F = new Set(), t = 1 - h.team, R = scoutRead(h), L = lateGame(h.team), m = S.score[h.team] - S.score[t]; F.p = h;
  if (R) { if (R.hog > 0.6) F.add('pack'); if (Math.abs(R.side) > 0.5 && d > 6) F.add('shade'); if (R.fav && R.fav.k > 0.4 && g) { const a = S.attack[h.team], fx = a * (BASKET_X - R.fav.u), fz = R.fav.v * a; if (hyp(h.pos.x - fx, h.pos.z - fz) < 3.5 && hyp(g.pos.x - fx, g.pos.z - fz) < hyp(h.pos.x - fx, h.pos.z - fz)) F.add('spot'); } if (R.topK > 0.5) F.add('deny'); }
  if (S.defense[t] === 'zone' && S.fc) F.add('zone'); if (pressing(t)) F.add('press'); { const C = S.cover && S.cover[t]; if (C && C.k === 'switch' && C.done && C.sc.handler === h && S.gameT - C.t0 < 3) F.add('switchd'); } if (h.post) { if (h.H - (g ? g.H : h.H) > 0.05) F.add('postm'); if (h.post.t > 0.7) F.add('postq'); }
  if (S.fc && LV.hh && LV.hh.p === h && L.burn < 0.1 && S.clock > 12) { if (S.gameT - LV.hh.t > 8.5 && !h.post) F.add('hog1'); if (LV.po && LV.po.np === 0 && S.shotClock < 9 && S.gameT - LV.po.t0 > 12) F.add('stuck9'); }
  const late = S.quarter >= 4 && S.clock < S.qlen * 0.3; if (late) { F.add('late'); if (Math.abs(m) <= 6) F.add('crunch'); if (L.hurry) F.add('rush'); if (L.burn > 0.1) F.add('milk'); if (m < 0) F.add('trail'); if (m > 0) F.add('lead'); if (Math.abs(m) <= 4) F.add('close'); if (Math.abs(m) <= 6 && S.clock > 18) F.add('near'); if (m === -3 && S.clock < 24) { F.add('lead3'); F.add('last'); } } if (LV.miss >= 6) F.add('dry'); if (Math.abs(m) >= 10) F.add('lead10'); if (F.has('switchd') && g && g.role - h.role >= 2) F.add('mis'); if (opp(h).filter(q => q !== g && inKey(q.pos.x, q.pos.z, S.attack[h.team])).length >= 3) F.add('paint3'); if (players.filter(p => p.sta < 0.5).length >= 4) F.add('tired'); if (LV.po && LV.po.np >= 4 && S.shotClock < 13) F.add('patient');
  if (late && L.burn > 0.15 && Math.random() < 0.4 && live([['slow']], { pri: 1, ttl: 0.5, gap: 60 })) return; if (late && L.hurry && Math.random() < 0.5 && live([['hurry']], { pri: 2, ttl: 0.5, gap: 50 })) return;
  // 隔一陣子就聊一下天（宵夜、停車、以前打球的事…）：朋友一起看球，不會每一句都在講球
  if (CA.t - (LV.hAt ?? CA.t - 20) > 42 && S.fc && !late && Math.random() < 0.6 && chatter('live', { max: clamp(S.shotClock - 4, 3, 13) })) { LV.hAt = CA.t; return; }
  if (CA.t - (LV.factT || -9) > 5 && factLine(F, { max: Math.max(2, lull() * 0.95) })) return; if (S.shotClock > 15 && liveRead()) return;
  if (CA.t - CA.free > 3.6 && S.fc && h.holdT > 1.6) { live([['n', 'still'], ['still'], ['n', 'hold'], ['n']], { p: h, pri: 1, ttl: 0.3, gap: 45, ok: () => ball.holder === h && !h.action }); return; }
  const quiet = CA.t - Math.max(LV.chat, (LV.factT || -9) + 3), room = clamp(S.shotClock - (S.fc ? 5 : 1), 3, 13); if (quiet < 11 || Math.random() > 0.62) { if (d > 6.6 && v < 1.4 && S.fc && h.holdT > 0.8 && Math.random() < 0.3) live([['n', 'hold'], ['hold'], ['n']], { p: h, pri: 1, ttl: 0.3, gap: 50, ok: () => ball.holder === h && !h.action }); return; }
  const k = [], tot = S.score[0] + S.score[1], ma = Math.abs(m), sc = S.screen[h.team]; if (sc) k.push('pnr'); if (h.post) k.push('post'); if (S.defense[t] === 'zone') k.push('zone'); if (LV.miss >= 4) k.push('cold'); if (S.quarter === 1 && S.clock > S.qlen * 0.62) k.push('early'); if (tot >= 20 && ma <= 4) k.push('close'); if (ma >= 12) k.push('lead'); if (S.quarter >= 4) k.push('late'); if (Math.max(...S.run) >= 7) k.push('run');
  if (PID[h.name] != null && Math.random() < 0.4 && chatter('pl', { id: 'pl' + PID[h.name], max: room })) return; if (k.length && Math.random() < 0.7 && chatter(pick(k), { max: room })) return; chatter('live', { max: room });
}
// 節間、暫停：從真的數據裡挑一兩樣講。先看有沒有要檢討的（失誤、籃板、放空檔、亂投、一個人包辦出手、罰球），主播唸數字，來賓接著講評；再補一樣好的
function reviewLines() {
  const A = [], x = S.stats, add = (id, w, alts, o, tag) => { if (!LV.rv[id]) A.push([alts, o, tag, w, id]); };
  for (let t = 0; t < 2; t++) {
    const m = x[t], y = x[1 - t], pct = m.fga ? Math.round(100 * m.fgm / m.fga) : 50, yp = y.fga ? Math.round(100 * y.fgm / y.fga) : 50; if (m.tov >= 5 && m.tov >= y.tov + 2) add('tov' + t, m.tov - y.tov, [['t:ttov', '#tt:' + m.tov]], { team: t }, 'tov');
    const r = [t, 1 - t].map(i => roster[i].reduce((s, p) => s + p.st.reb, 0)); if (r[1] - r[0] >= 5) add('reb', (r[1] - r[0]) / 2, [['t:treb', '#hi:' + r[1], '#lo:' + r[0]]], { team: 1 - t }, 'reb');
    if (m.fga >= 10 && pct <= 36) add('low' + t, (40 - pct) / 3, [['t:tfg', '#pc:' + (pct < 30 ? 20 : 30)]], { team: t }, 'low'); if (y.fga >= 10 && yp >= 50 && LV.leak[t] > y.fgm * 0.5) add('leak' + t, 4, [['rvleak', 't:tfg', '#pc:' + clamp(Math.floor(yp / 10) * 10, 50, 70)]], { team: 1 - t }, 'leak');
    if (m.fta >= 6 && m.ftm / m.fta <= 0.55) add('ft' + t, 3, [['t:tft', '#fa:' + m.fta, '#sb:' + m.ftm]], { team: t }, 'ft'); if (LV.sel[t] >= 3) add('sel', LV.sel[t], [['rvsel']], {}, 'sel');
    for (const p of roster[t]) { const s = p.st, sh = [['n', '#sa:' + s.fga, '#sb:' + s.fgm]]; if (s.fga >= 6 && s.fgm / s.fga <= 0.3) add('c' + p.name, 4, sh, { p }, 'coldp'); else if (m.fga >= 12 && s.fga >= m.fga * 0.42 && s.fgm / s.fga < 0.5) add('h' + p.name, 4, sh, { p }, 'hog'); if (s.tov >= 4) add('t' + p.name, s.tov, [['n', '#to:' + s.tov]], { p }, 'tovp'); }
  }
  LV.sel = [0, 0]; return A.sort((a, b) => b[3] * (0.6 + Math.random()) - a[3] * (0.6 + Math.random()));
}
function statLines(n = 2) {
  const A = [], all = [...roster[0], ...roster[1]], top = all.slice().sort((a, b) => b.st.pts - a.st.pts)[0], x = S.stats; if (top && top.st.pts >= 6 && top.st.pts > Math.max(...all.filter(p => p !== top).map(p => p.st.pts))) A.push([[['topsc', 'n', '#pt:' + top.st.pts]], { p: top }]);
  for (let t = 0; t < 2; t++) if (x[t].fga >= 8) { const q = Math.round(100 * x[t].fgm / x[t].fga); if (q >= 50) A.push([[['t:tfg', '#pc:' + Math.min(70, Math.floor(q / 10) * 10)]], { team: t }]); }
  const R = reviewLines().slice(0, n); for (const r of R) LV.rv[r[4]] = 1; A.sort(() => Math.random() - 0.5); return n > 1 ? [...A.slice(0, Math.max(1, n - R.length)), ...R] : (R.length ? R : A).slice(0, 1);
}
// 一句接一句：主播唸完數字，來賓的講評講完了才換下一句
const chain = (L, end) => () => { const c = L.shift(), go = chain(L, end), ph = S.phase; if (!c) { end && end(); return; } if (!live(c[0], { ...c[1], pri: 6, ttl: 2.5, gap: 0, must: true, then: [() => { if (!c[2]) { go(); return; } const F = new Set(['rv', c[2]]); F.p = c[1].p; const d = factLine(F); if (d) later(d + 0.2, () => { if (S.phase === ph) go(); }); else go(); }] })) go(); };
// 節間、賽後
function pbpBreak() {
  lvSave(); const q = S.quarter, w = S.score[0] > S.score[1] ? 0 : 1, over = q >= 4 && S.score[0] !== S.score[1], in_ = () => S.phase === 'break' || S.phase === 'over'; TK.d = null; const rd = () => { const r = scoreSeq(); if (r) live(r[0], { ...r[1], pri: 6, ttl: 3, then: [] }); return r; };
  if (!over) { cast(['e' + Math.min(q, 4)], { pri: 7, ttl: 3, yell: q >= 4 ? 'wow' : null, then: [() => { const r = scoreSeq(), nx = () => talk(q === 1 ? 'q1' : q === 2 ? 'half' : q === 3 ? 'q3' : 'ot', { pri: 6, ok: in_, wait: 0.4, gap: 60 }); const st = chain(statLines(q === 2 ? 2 : 1), nx); if (r && q < 4) live(r[0], { ...r[1], pri: 6, ttl: 3, then: [st] }); else st(); }] }); return; }
  const m = Math.abs(S.score[0] - S.score[1]), mvp = S.mvp, fin = () => talk(q > 4 ? 'eot' : m <= 8 ? 'eclose' : 'ebig', { pri: 6, ok: in_, wait: 0.5, gap: 60 }), end = () => { const R = reviewLines().filter(r => r[1].p ? r[1].p.team === 1 - w : r[4] === 'reb' ? r[1].team === w : r[4].startsWith('leak') ? r[1].team === w : r[1].team === 1 - w); chain(R.slice(0, 1), fin)(); },   // 賽後先檢討輸的那一隊
    hi = Math.max(...S.score), lo = Math.min(...S.score);
  const mv = () => { if (!(mvp && PID[mvp.name] != null && live([['mvp', 'nx']], { p: mvp, pri: 6, ttl: 2, gap: 0, must: true, then: [() => { if (!live([['n', '#pt:' + mvp.st.pts]], { p: mvp, pri: 6, ttl: 2, gap: 0, must: true, then: [() => { if (!talk('mvp', { pri: 6, ok: in_, then: end, gap: 60 })) end(); }] })) end(); }] }))) end(); };
  cast(['win_t'], { team: w, pri: 7, ttl: 3, yell: 'wow', ypr: 1, then: [[['grats_t'], { team: w, pri: 6, ttl: 3, then: [() => { if (hi > 120 || !live([['now', '#hi:' + hi, '#lo:' + lo], ['#hi:' + hi, '#lo:' + lo]], { pri: 6, ttl: 2, gap: 0, must: true, then: [mv] })) mv(); }] }]] });
}


import {gatherStep,rangeShot} from './shot-form.js';

// ================= 動作播放 =================
const downed = p => !!p && (p.action === 'fall' || p.action === 'getup' || p.fallen || p.action === 'dive'); // 跌坐在地或正在爬起來
const canAct = p => !!p && !p.action && !!p.A && !airborne(p);
// 播一段全身真人動作；o.on(事件) 對應片段裡的關鍵時刻（起跳、出手、落地、抓到球…）
function act(p, name, clip, o = {}) {
  if (name === 'layup' || name === 'dunk') p.fade = false;
  p.A.fix = null; p.tipped = false; p.action = name; p.actT = 0; p.evs = {}; p.sh = null; p.dunk = null; p.reachBall = null; p.A.an.absorb(); if (p.A.bl.on && !o.keepBall) p.A.bl.m = 'act';
  p.act = p.A.an.play(clip, { ...o, layup:name==='layup', on: (k, a) => { p.evs[k] = p.actT; o.on && o.on(k, a); }, end: a => { p.action = null; p.act = null; p.reachBall = null; o.end && o.end(a); } });
  // Every layup needs the attacking basket, including a step-through
  // after a pump fake. The arm and hand solver uses it before release.
  if(name==='layup')p.act.attack=S.attack[p.team];
  return p.act;
}
const evFrame = (clip, k) => db.by[clip].i[k];
const secTo = (A, k) => { const q = A.fast ? clamp(A.fast.to - A.from, 0, Math.max(0, A.ev[k] - A.from)) : 0; return Math.max(0, (A.ev[k] - A.from - q) / 30 / A.spd + (q ? q / 30 / A.spd / A.fast.r : 0)); };
// 從第 f 幀到出手還要幾秒：起跳前照收球的快慢、離地以後照跳多高（跳得高，在空中的時間就長）
const relLeft = (A, f = A.from) => { const e = A.ev.rel, o = Math.min(e, A.ev.off ?? e), F = A.fast, q = F ? clamp(Math.min(F.to, e) - f, 0, Math.max(0, o - f)) : 0; return Math.max(0, (Math.max(0, o - f) - q + (q ? q / F.r : 0)) / 30 / A.spd + (e - Math.max(f, o)) / 30 / A.spd * Math.sqrt(A.hs || 1)); };
// 球落點預測：t 秒後球的位置（含彈地）
function ballAt(t, o = V3()) { const p = o.copy(ball.pos); let vx = ball.vel.x, vy = ball.vel.y, vz = ball.vel.z; const n = Math.max(1, Math.ceil(t / 0.033)), h = t / n; for (let i = 0; i < n; i++) { vy -= G * h; p.x += vx * h; p.y += vy * h; p.z += vz * h; if (p.y < BALL_R) { p.y = BALL_R; vy = Math.abs(vy) * 0.76; vx *= 0.88; vz *= 0.88; } } return p; }

// ================= 球權 =================
function setPoss(team) { if (team !== S.poss) { S.passN = 0; S.shotClock = 24; S.poss = team; S.prs = null; S.fc = false; S.bcT = 0; S.chant = team === 1 && Math.random() < (S.quarter >= 4 && Math.abs(S.score[0] - S.score[1]) <= 10 ? 0.85 : 0.3); S.chantT = 0.4; for (const p of players) { p.keyT = 0; p.dkeyT = 0; p.post = null; } S.screen = [null, null]; if (team >= 0) aiCoach(team); } }
function aiCoach(offTeam) {
  if (offTeam === 1 || AUTO) { const r = Math.random(), F = clubAI(offTeam).fam || [0.4, 0.7, 0.88]; S.play[offTeam] = r < F[0] ? 'motion' : r < F[1] ? 'pnr' : r < F[2] ? 'post' : 'three'; if (S.play[offTeam] !== 'post' && paintD(1 - offTeam) < -0.5 && Math.random() < 0.25) S.play[offTeam] = 'post'; }   // 每一隊愛跑的東西不一樣（roster.js 的 ai.fam：傳切、擋拆、低位、外線的分界）
  const dt = 1 - offTeam;
  if (dt === 1 || AUTO) { const old = S.defense[dt], own = S.tacBy && S.tacBy[dt]; if (!own && (old === 'press' || Math.random() < 0.3)) S.defense[dt] = pickDefense(dt); if (old !== S.defense[dt] && dt === 1 && !AUTO) cast([S.defense[1] + '_t'], { team: 1, pri: 2, ttl: 5, cd: 80, cdk: 'def' }); }   // 全場緊迫另外在發球前決定（10g_coach.js 的 pressCall）
}
const DEF_NAMES = { man: '人盯人', zone: '2-3 區域聯防', press: '全場緊迫盯人' }, PLAY_NAMES = { motion: '自由進攻', pnr: '擋拆', post: '低位單打', three: '三分戰術' };
// A defender can knock the ball away without winning it. Last touch
// determines the inbound, control determines the turnover and steal.
function pokeLoose(handler,defender){
  releaseBall(handler,'loose');
  ball.poke={handler,defender};
  ball.lastTeam=defender.team;
  sfx.poke(ball.pos,camera);
}
function shotOnPass(p){
  return !globalThis.OLDSHOT && S.phase==='live' && ball.holder===p &&
    p.action==='pass' && p.passTo && p.passKind!=='oop' && !isUser(p.passTo);
}
// A pass may brush the receiver's own shirt before the palms close.
// A defender's deflection changes the last touch and ends the request.
function expectCatch(pass,p){
  return pass && pass.to?.team===p.team && !pass.lob && ball.lastTeam===p.team &&
    (pass.to===p || pass.from===p && !isUser(pass.to));
}
function giveBall(p, how) {
  if (S.pendingFT) return; // 犯規後的球等罰球
  if(S.phase==='inbound' && S.ib?.step==='passed' && invalidTouch(p,S.ib)){
    outOfBounds(ball.pos.x,ball.pos.z,S.ib.team);
    return;
  }
  // Later quarters follow the first controlled possession, not the tip.
  if(S.poss<0 && S.tip?.res){
    if(S.quarter===1)S.arrow=1-p.team;
    hudT=0;
  }
  const poke=ball.poke;
  ball.poke=null;
  // A bad pass off a body is a turnover only if the other team
  // recovers. A passive collision alone does not earn a steal.
  if(!poke && how==='loose' && ball.state==='loose' && ball.pass?.carom &&
     S.phase==='live' && S.poss===ball.pass.from.team && S.poss!==p.team){
    S.stats[S.poss].tov++;
    ball.pass.from.st.tov++;
  }
  if(poke && how==='loose' && ball.state==='loose' && S.phase==='live' &&
     S.poss===poke.handler.team && p.team===poke.defender.team){
    const {defender,handler}=poke;
    S.stats[p.team].stl++;
    defender.st.stl++;
    S.stats[handler.team].tov++;
    handler.st.tov++;
    pbpSteal(defender,!!poke.pass,handler);
  }
  const changed = p.team !== S.poss, wasShot = ball.state === 'shot' || ball.missed, passer = ball.pass ? ball.pass.from : null;
  if (wasShot && how === 'rebound' && p.team === 1 && ball.lastTeam === 0 && S.phase === 'live') sfx.groan();
  if (wasShot && how === 'rebound' && S.phase === 'live') {
    sfx.rebound(p.pos,camera,p.team===ball.lastTeam);
    if (p.team === ball.lastTeam) { S.stats[p.team].oreb = (S.stats[p.team].oreb || 0) + 1; pbpRebound(p, true); } else pbpRebound(p, false); }
  if(ball.pass?.lob && ball.pass.to!==p){
    const cutter=ball.pass.to;
    cancelLobGrip(cutter);
    cutter.oop=null;
  }
  // Only a clean reception of this exact pass can carry a tap
  // across the change of controller. Never inherit an intercepted tap.
  const feed=how==='pass' && ball.state==='pass' && ball.pass;
  const knockedBack=feed && ball.lastTeam===1-p.team;
  // The option to advance belongs only to this recovery. A catch of
  // a pass, including the throw-in itself, cannot inherit it.
  p.mayAdvance=(S.phase==='live' || S.phase==='inbound' && changed) && (changed || how==='rebound') &&
    (how==='rebound' || how==='steal' || how==='loose') && !inFront(p.team,p.pos.x);
  p.quickShot=feed && feed.to===p && expectCatch(feed,p) ? feed.quickShot : null;
  // A shirt can brush the pass just before the intended receiver
  // secures it. Only a continuing press counts through that glance.
  // A tap, a longer scramble or any change of possession cancels it.
  const glanced=how==='loose' && !changed && S.phase==='live' && !wasShot && !poke && ball.pass;
  if(glanced?.carom && S.gameT-glanced.caromTime<=.075 && glanced.to===p &&
     glanced.from.team===p.team && glanced.quickShot && glanced.quickShot.up==null){
    p.quickShot={...glanced.quickShot,holdAfterTip:true};
  }
  const intercepted=how==='steal' && ball.state==='pass' && p.lane?.ps===ball.pass ||
    how==='loose' && !!(poke?.pass || ball.pass?.carom) && !!p.A.pendingGive;
  // Sample incoming velocity before transferring possession.
  p.catchStride = how==='pass' && ball.pass?.to===p && speedOf(p)>1.25 ? {x:p.vel.x,z:p.vel.z} : null;
  if(S.phase==='live')sfx.receive(ball,p,camera,how,p===ctrl);
  else if(how!=='loose')sfx.catch(how==='pass' ? (p===ctrl?.9:.55) : 1.2);
  if(ball.swipes)ball.swipes.length=0;
  ball.state = 'held'; ball.holder = p; ball.shot = null; ball.pass = null; ball.lastTeam = p.team; ball.vel.set(0, 0, 0);
  // The five-second post count belongs to a continuous dribble.
  // A return pass or a recovered deflection begins a new possession
  // for this player even when the team keeps the shot clock.
  p.backT=0;
  p.holdT = 0; p.pickAt = -9; p.decT = rand(0.15, 0.35); p.drib = false; p.usedDrib = false; p.catchT = S.gameT; p.combo = 0; p.lastMove = null; p.lastMoveT = 0; p.space = null; p.moveOn = 0; p.closeT = 0;
  // 空接已從觸球點沿手掌滾入。取得球權時保留這段動量。
  if (!p.dunk?.guiding) p.A.take(ball.pos.x, ball.pos.y, ball.pos.z, p.act && p.act.c.b != null ? 'act' : 'hold',intercepted);
  p.A.reach[0] = p.A.reach[1] = null;
  if (how === 'rebound' || (wasShot && how !== 'pass')) { S.stats[p.team].reb++; p.st.reb++; if (p.team === S.poss && ball.rimTouched) S.shotClock = 14; else setPoss(p.team); S.fc = inFront(p.team, p.pos.x); } else setPoss(p.team);
  if (how === 'pass' && S.phase === 'live') triCatch(p);
  if (how === 'loose' || how === 'steal') S.fc = inFront(p.team, p.pos.x);
  if (globalThis.CAL && changed) calTurn(p, how);
  if (S.phase === 'live' && changed && (how === 'steal' || how === 'loose' || (how === 'rebound' && wasShot))) { S.trans = { team: p.team, t: 4.5 * (2 - (clubAI(p.team).tempo || 1)) * (clubAI(p.team).run || 1) }; S.back = { team: p.team, t0: S.gameT }; transMatch(p); }   // 攻守轉換：對位照現在站的位置重新分（10e_rotate.js），要在下面決定玩家接手誰之前
  if (how === 'pass' && !S.trans && S.shotClock > 21 && clubAI(p.team).tempo < 0.9 && !inFront(p.team, p.pos.x) && !isUser(p)) S.trans = { team: p.team, t: 3.4 };   // 快節奏的球隊：對方剛得分也馬上往前推
  if (how === 'pass' && S.phase === 'live') { const g = guardOf(p); if (g && hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z) > 1.8) g.closeT = 1.1; }
  ball.missed = false; ball.rimTouched = false; if (how === 'pass' && S.phase === 'live') pbpCatch(p, nearestOpp(p)[1]);
  if(how==='pass' && passer && passer.team===p.team){
    S.assist={passer,to:p,t:S.gameT};
    if(S.phase==='live' && S.fc && !inFront(p.team,p.pos.x)){
      // The team never had control in the frontcourt: this same pass
      // came from the backcourt and was caught on the run just short
      // of the line. The leading edge crossing is not a backcourt.
      if(!knockedBack && !feed?.crossed){violation('回場違例',true);return}
      S.fc=false;if(knockedBack)S.bcT=0;
    }
  }
  if(S.phase==='inbound'){
    // NBA Rule 8 III-e. The exception applies to the throw-in itself,
    // never to the next live pass. Steals establish a new possession.
    const same=S.ib?.team===p.team;
    const back=!inFront(p.team,p.pos.x);
    S.phase='live';S.ib=null;
    if(same && back && !knockedBack && frontThrowRequired()){
      violation('回場違例',true);return;
    }
    S.fc=!back;
    if(!same || S.ibFront || !back)S.bcT=0;
  }
  if (S.phase === 'tipoff') S.phase = 'live';
  followBall(p, changed, how === 'pass' ? passer : null);
}
// 對位：預設照位置（第幾個防第幾個）。防守時可能換過防（S.dmap：我方第 i 個人現在防對方第幾個；S.dmapB：對方防守時的同一張表。見 10c_plays.js 的 userSwitch、10e_rotate.js），
// 所以一律用這兩個函式查，不要直接寫 teams[..][p.idx]
const dmapOf = t => t ? S.dmapB : S.dmap;
function guardOf(handler) { const m = dmapOf(1 - handler.team); if (m) { for (const q of teams[1 - handler.team]) if (q && m[q.idx] === handler.idx) return q; } return teams[1 - handler.team][handler.idx]; }
function manOf(p) { const m = dmapOf(p.team); return teams[1 - p.team][m ? m[p.idx] : p.idx]; }
// 傳球：手只在離手的位置留一下下（不然會彈），馬上照動作本身把手臂送出去——留太久會變成球走了、手停在半路
function releaseBall(p, state) {
  if(ball.swipes)ball.swipes.length=0;
  p.backT=0; ball.poke=null; const b = p.A.bl; ball.pos.set(b.x, b.y, b.z); p.A.drop(state === 'shot', state === 'pass' ? 0.03 : 0); if (state === 'shot') p.A.snapT = 0.3; ball.state = state; ball.holder = null; ball.lastTeam = p.team; p.drib = false; p.usedDrib = false; }
function startDribble(p, hand) {
  if (p.drib || p.usedDrib || ball.holder !== p || p.action) return false;
  const A = p.A;
  const choose = hand == null;
  if (choose) {
    const g = nearestOpp(p)[0];
    hand = A.hand;
    if (g && S.phase === 'live') {
      const a = wrap(dirTo(p, g.pos.x, g.pos.z) - p.facing);
      if (Math.abs(a) > 0.35 && Math.abs(a) < 2.4) hand = a > 0 ? 1 : 0;
    }
  }
  if (A.heldCatch || A.receiveT > 0) hand = A.catchToDribble(hand, choose);
  p.drib = true;
  A.bl.m = 'drib';
  A.hand = A.bl.h = hand;
  A.mode = '';
  A.setMode('drib');
  A.an.startDrib = 1;
  A.an.dribGo = 1;
  A.an.want = true;
  return true;
}
function pickUp(p) { if (p.drib) { p.pickAt = S.gameT; p.backT=0; p.drib = false; p.usedDrib = true; } if (p.A.bl.on) p.A.bl.m = 'hold'; }
function launch(from, target, apexExtra) { const H = Math.max(from.y, target.y) + apexExtra, vy = Math.sqrt(2 * G * (H - from.y)), t = vy / G + Math.sqrt(2 * (H - target.y) / G); return V3((target.x - from.x) / t, vy, (target.z - from.z) / t); }

// ================= 投籃 =================
// 命中率：先看有沒有人守。大空檔的機率高很多（但不會每球都進），有人貼著手就明顯變低
// 防守的人離多遠（公尺） → 0 貼身、0.5 有點空、1 大空檔
const openness = cd => smooth(0.85, 2.9, cd);
// 籃下出手被干擾多少（0 沒人管、1 有人跳起來把手罩在球要走的路上）。
// 看的是防守者離「出手的人到籃框」這條路線多近、手有沒有舉、有沒有跳；被甩在身後的人幾乎不算
function finishPress(p) {
  const fx = basketX(p.team) - p.pos.x, fz = -p.pos.z, fl = hyp(fx, fz) || 1; let w = 0, w2 = 0;
  for (const q of opp(p)) {
    if (!q.A || q.hidden || downed(q)) continue;
    const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, d = hyp(dx, dz); if (d > fl + 1.6) continue;
    const u = clamp((dx * fx + dz * fz) / (fl * fl), 0, 1), r = hyp(dx - fx * u, dz - fz * u) + (dx * fx + dz * fz < -0.2 * fl * d ? 0.35 : 0);
    const up = airborne(q) || q.action === 'block' || q.action === 'contest', act = up ? 1 : q.handsUp > 0.12 ? 0.66 : 0.42;
    const k = (1 - smooth(0.4, up ? 1.4 : 1.15, r)) * act * clamp(0.55 * q.def + 0.45 * q.blk, 0.8, 1.25) * (q.slowT > 0.15 ? 0.6 : 1);
    if (k > w) { w2 = w; w = k; } else w2 = Math.max(w2, k);
  }
  return Math.min(1, w + w2 * 0.3) * (p.openT > 0 ? 0.6 : 1);
}
function shotProb(p, d, cd, three, kind) {
  if (kind === 'layup' && !p.floater) {   // 上籃、挑籃：沒人干擾就該進；越靠近、手越高、跳得越準的防守越難進
    const w = finishPress(p), nd = nearestOpp(p)[0], A = clubAI(p.team), k = 0.25 + 0.75 * w;
    return lerp(0.985, isUser(p) ? 0.50 : 0.43, w)   // 電腦沒有手指可以對時機，被干擾時低一點
      - (nd && nd.blk > 1.6 ? 0.06 * w : 0) - 0.11 * paintD(1 - p.team) * k + (p.slash ? 0.05 * w : 0) - (A.cold && A.star !== p.uid ? A.cold * k : 0) - (1 - p.sta) * (0.05 + 0.08 * w);
  }
  if (p.openT > 0) cd += 1.0; if (kind === 'hook') cd *= 1; const flt = kind === 'layup' && p.floater, o = openness(cd), nd = nearestOpp(p)[0], dq = nd ? clamp(nd.def, 0.8, 1.35) : 1, rimP = nd && nd.blk > 1.6 && cd < 1.8 && hyp(nd.pos.x - basketX(p.team), nd.pos.z) < 2.2; let a, b;   // a 被貼住、b 大空檔
  if (kind === 'dunk') { const w = rimWall(p); a = 0.92 - 0.46 * w * (1.35 - postering(p)); b = 0.99 - 0.2 * w; } else if (flt) { const k = 0.6 + 0.4 * p.floatSk; a = clamp(0.50 - (d - 2.2) * 0.07, 0.30, 0.50) * k; b = clamp(0.84 - (d - 2.2) * 0.07, 0.62, 0.84) * k; } 
  else if (kind === 'hook') { a = (d < 2.5 ? 0.48 : d < 4 ? 0.40 : 0.28) * p.shoot; b = (d < 2.5 ? 0.80 : d < 4 ? 0.68 : 0.50) * p.shoot; }
  else { const T = [[0, 0.46, 0.91], [2.5, 0.40, 0.84], [4.5, 0.34, 0.75], [7.0, 0.30, 0.67], [7.3, 0.24, 0.60], [8.4, 0.20, 0.54], [9.4, 0.12, 0.33], [10.6, 0.06, 0.15], [13, 0.02, 0.04]]; let k = 0; while (k < T.length - 2 && d > T[k + 1][0]) k++; const u = clamp((d - T[k][0]) / (T[k + 1][0] - T[k][0]), 0, 1), sk = three ? p.three : p.shoot; a = lerp(T[k][1], T[k + 1][1], u) * sk; b = lerp(T[k][2], T[k + 1][2], u) * (0.5 + 0.5 * sk); if (speedOf(p) > 2.4) { a -= 0.03; b -= 0.06; } }
  let q = lerp(a - (dq - 1) * (kind === 'dunk' ? 0.08 : 0.22) * (1 - o), b, o); if (rimP) q -= kind === 'dunk' ? 0.05 : 0; q -= kind === 'jump' && d > 3.4 ? 0.085 * lineD(1 - p.team) * (1 - 0.85 * o) : 0.11 * paintD(1 - p.team) * (1 - 0.7 * o);   // 防守硬的球隊：同樣的距離也更難投（手一定在臉上、腳步站得住）；籃下弱的反過來
  { const A = clubAI(p.team); if (A.cold && A.star !== p.uid && kind !== 'dunk') q -= A.cold; }   // 進攻不是強項的球隊（台中）、王牌以外的人（台南）
  return q - crowdTax(p, kind) - pullTax(p, kind, three, o) - (1 - p.sta) * (0.12 - 0.06 * o);
}
// 自己運球拔起來投，比接到球就投難：腳步還沒停穩、球剛從地上收起來。控球越好的人差越少；真的大空檔只差一點
function pullTax(p, kind, three, o) { if (kind !== 'jump' || !(ball.holder === p && p.drib || S.gameT - (p.pickAt ?? -9) < 1.1)) return 0; return (three ? 0.085 : 0.035) * clamp(1.75 - 0.7 * p.handle, 0.55, 1.2) * (1 - 0.45 * o); }
// 除了最近的那個防守者，身邊每多一個人擋在前面或旁邊就更難進（被甩在身後的不算）。原本只看最近的一個，兩個人包夾跟一個人守一樣好進
function crowdTax(p, kind) {
  const near = nearestOpp(p)[0], bx = basketX(p.team), fx = bx - p.pos.x, fz = -p.pos.z, fl = hyp(fx, fz) || 1, cost = { layup: 0.11, hook: 0.07, jump: 0.07, dunk: 0.04 }[kind] || 0.05; let t = 0;
  for (const q of opp(p)) { if (q === near || downed(q)) continue; const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, d = hyp(dx, dz); if (d > 1.7 || (dx * fx + dz * fz) / (fl * (d || 1)) < -0.35) continue; t += cost * smooth(1.7, 0.9, d); }
  return Math.min(t, cost * 2);
}
// Read the shooting lane once when the meter appears. A defender on the
// far shoulder cannot shrink it merely by standing close to the hip.
const NORMAL_RANGE=8.6;
function shotWindow(p,d,three,moving){
  const x=basketX(p.team)-p.pos.x,z=-p.pos.z;
  let pressure=0;
  for(const q of opp(p)){
    if(!q.A || q.hidden || downed(q))continue;
    const a=q.pos.x-p.pos.x,b=q.pos.z-p.pos.z,dist=hyp(a,b);
    if(dist>2.4)continue;
    const forward=(a*x+b*z)/(d*dist || 1);
    const front=smooth(-.1,.82,forward);
    const raised=airborne(q) || q.action==='block' || q.action==='contest';
    const active=raised?1:q.handsUp>.12?.84:.50;
    const close=1-smooth(.61,raised?2.38:1.98,dist);
    const tight=front*active*close*clamp(q.def,.9,1.3);
    pressure=Math.max(pressure,tight);
  }
  let w=.062*(three?p.three:p.shoot);
  w*=d<5?1.15:d<7.24?1:d<=NORMAL_RANGE?.88:.60;
  w*=1-.55*clamp(pressure,0,1);
  if(moving)w*=.85;
  w*=(.85+.15*p.sta)*[1.4,1.15,1][S.diff];
  // Keep a usable release even at 30 Hz. For a reluctant shooter
  // the old flat minimum erased the advantage of getting open.
  // Reserve a little more time for a clean look in normal range.
  const floor=d<=NORMAL_RANGE ? .032-.008*smooth(0,.6,pressure) : .024;
  return clamp(w,floor,.10);
}
// 上籃、拋投、勾射也有甜蜜點：手舉到最高、球要離開手指的那一刻放開就進。防守越積極，綠色區越窄
function finishWindow(p, kind) {
  const w = finishPress(p); let r = kind === 'hook' ? 0.060 * p.shoot : p.floater ? 0.062 * p.floatSk : 0.080 * (p.slash ? 1.1 : 1);
  r *= (1 - 0.55 * w) * (0.85 + 0.15 * p.sta) * [1.4, 1.15, 1][S.diff];
  return clamp(r, 0.036 - 0.008 * w, 0.11);
}
// 手指已經放開（點一下就走）＝不看時機，照防守的狀況算；還按著的才出現力道條
function finishMeter(p, A) {
  p.sh = null; if (!isUser(p) || p.forceMake != null) return;
  const rT = relLeft(A); if (!(rT > 0.05)) return;
  p.sh = { t: 0, T: rT, R: rT + LATE, up: null, win: finishWindow(p, p.shotKind), lay: true };
  if (inp.b1) setZone(p.sh); else { p.sh.tap = true; p.sh.up = rT; }
}
// 站穩、修正腳步會讓動作比原本估的慢一點：離出手還有一段時間時，照動作現在走到哪裡重新估，綠色區才會剛好在球離開手的那一刻
function aimFinish(p) {
  const q = p.sh, A = p.act, an = p.A.an; if (q.up != null || p.released || !A || A.scoop || an.act !== A) return;
  const left = relLeft(A, an.f);
  if (left > 0.1 && Math.abs(q.t + left - q.T) > 0.012) { q.T = q.t + left; q.R = q.T + LATE; if (isUser(p) && !q.tap) markZone(q); }
}
// 跳投片段：from＝切入點範圍（片段幀）、az＝球飛出去的方向相對身體朝向（度）、rate＝速度
const JS = { js1: { from: [7, 13], az: -21, rate: 1.06 }, js2: { from: [4, 10], az: -19, rate: 1.0 }, js3: { from: [9, 15], az: -19, rate: 1.06 }, js4: { from: [15, 26], az: -6, rate: 1.24 }, js5: { from: [46, 53], az: -9, rate: 1.12 }, js6: { from: [5, 16], az: 6, rate: 1.1 }, js7: { from: [14, 26], az: -28, rate: 1.16 }, ss5: { from: [11, 16], az: -21, rate: 1.05 }, ss6: { from: [12, 17], az: -25, rate: 1.05 },
  gs1: { from: [23, 28], az: -38, rate: 1.1 }, gs2: { from: [8, 20], az: -28, rate: 1.14 }, gs3: { from: [15, 21], az: -14, rate: 1.06 }, gs4: { from: [13, 17], az: -36, rate: 1.22 }, gs5: { from: [16, 21], az: -46, rate: 1.05 } };
const STYLE = [['js1', 'js1'], ['js2', 'gs3'], ['js3', 'js3'], ['js1', 'ss5'], ['js3', 'gs1'], ['js2', 'js1']];
const GATHER = { js4: 1.62, js5: 1.36, js6: 1.5, js7: 1.5, js1: 1.12, js3: 1.12, gs2: 1.5, gs4: 1.25, ss5: 1.15, ss6: 1.15 };
// 每位球員有自己的一套投籃片段：j 定點、p 往前急停、l／r 往左右移動、b 後撤步、f 後仰、t 轉身、h 罰球（片段名＝代號＋背號，高雄隊＋100）
const sigId = p => p.sid ?? p.uid, sig = (p, tag) => { const n = tag + p.uid; if (db.by[n]) return n; const k = tag + sigId(p); return db.by[k] ? k : null; };   // 自己有做的動作先用自己的，沒有才借體型、位置相近的人的
const jsOf = n => { const j = db.by[n] && db.by[n].j; return j ? { from: j.fr, az: j.az, rate: j.rt, gr: j.gr, fh: j.fh } : { ...JS[n], gr: GATHER[n] }; };
function jumpShot(p, fade, turn, pullUp = false) {
  const bx = basketX(p.team), d = distB(p), three = isThreeSpot(p.pos.x, p.pos.z, p.team), az = dirTo(p, bx, 0), v = speedOf(p), m = v > 0.4 ? wrap(Math.atan2(p.vel.x, p.vel.z) - az) : 0, mir = !!p.lefty, sg = mir ? -1 : 1; let clip, tag;
  if (turn) { clip = 'gs4'; tag = 't'; } else if (fade) { clip = 'gs5'; tag = 'f'; } else if (v > 2.0) { clip = Math.abs(m) < 0.85 ? (p.drib ? (p.style % 3 === 2 ? 'gs2' : v > 3 || p.style % 2 ? 'js4' : 'js7') : 'js7') : Math.abs(m) > 2.3 ? 'js5' : m < 0 ? 'js6' : 'js5'; tag = Math.abs(m) < 0.85 ? 'p' : Math.abs(m) > 2.3 ? 'l' : m * sg < 0 ? 'r' : 'l'; } else { clip = STYLE[p.style][three ? 1 : 0]; tag = 'j'; }
  if (pullUp) tag = 'p';
  const step = tag==='j' && S.phase==='live' && !p.sbShot && !p.forceJS && gatherStep(p,az);
  if (step) tag=step.tag;
  if (p.sbShot) { p.sbShot = false; clip = 'gs1'; tag = 'b'; } clip = sig(p, tag) || clip; if (p.forceJS) clip = p.forceJS; if (p.drib) pickUp(p); const J = jsOf(clip), az2 = () => dirTo(p, bx, 0) - J.az * sg * D2R;
  // off 事件在這一格更新球員位置前送出，此時 p.pos 還是最後的地面位置。
  // 有些投籃片段沒有離地事件，讓 releaseShot 直接採用當下位置。
  p.shotX = p.shotZ = null;
  p.shotKind = 'jump'; p.released = false; const close = nearestOpp(p)[1];
  const ci = db.by[clip].i, mt = tag === 'j' && ci.load != null && v < 0.6 ? [J.from[0] + 1, Math.max(J.from[0] + 1, Math.min(J.from[1], Math.round(ci.load) - 1))] : J.from;   // 站著投：從膝蓋還在往下蹲的那幾格接進去（先沉一下再起來，球也跟著沉），不要直接從最低點往上彈
  const A = act(p, 'shoot', clip, { mir, match: mt, late: 0.02, key: 'rel', tgt: { yaw: az2() }, gain: 1.9, rate: J.rate, on: k => {
    if (k === 'off') {
      p.shotX = p.pos.x; p.shotZ = p.pos.z;
      if (A.fadeAway) {
        // 起跳那一刻一次決定速度，落地前不再隨搖桿變向。靠邊線時給雙腳留空間。
        const x = -Math.sin(az), z = -Math.cos(az);
        const edge = Math.min((HX-.4-Math.sign(x)*p.pos.x)/Math.max(.001,Math.abs(x)),
          (HZ-.4-Math.sign(z)*p.pos.z)/Math.max(.001,Math.abs(z)));
        // Both the face-up and turnaround clips already retreat. Set one
        // airborne velocity and let the planted foot absorb it on landing.
        const time = (A.ev.land-A.ev.off)/(30*A.spd);
        const space = smooth(.24,1.08,edge);
        const travel = (.51+.074*smooth(0,4,v))*space;
        A.bal = {x:x*travel/time,z:z*travel/time};
        p.A.an.dvx = p.A.an.dvz = 0;
      }
    }
    // A gather can still become a fake. Call the shot from the planted
    // position at take-off, or on release for clips without that marker.
    if ((k==='off' || (k==='rel' && A.ev.off==null)) &&
        !p.released && ball.holder===p && S.phase==='live')
      pbpShotUp(p);
    if (k === 'rel' && !p.released && ball.holder === p) releaseShot(p);
    if (k === 'land') p.landT = 0.2;
  }, end: () => { p.sh = null; } });
  A.jumpShot = true;
  // Use the same two-hand gather and pad clearance as a close finish
  // while turning out of the post. The clip and scoring stay jump shots.
  if(turn){A.layup=true;A.attack=S.attack[p.team]}
  A.pullUp = tag === 'p';
  if (A.pullUp || tag === 'l' || tag === 'r') A.gatherVelocity = step || {x:p.vel.x,z:p.vel.z};
  // The final signature may have switched to a step-back. Only call
  // and score a fade when this clip actually carries the lean and plant.
  if ((tag==='f' || tag==='t') && !p.forceJS && A.ev.off < A.ev.rel && A.ev.rel < A.ev.land) {
    A.fadeAway = {x:Math.sin(az), z:Math.cos(az), turn:tag==='t', lean:.393+.042*smooth(.55,2.3,2.7-close)};
  }
  p.fade = !!A.fadeAway;
  A.az = az2; if (A.ev.land) A.to = Math.min(A.to, A.ev.land + 9); if (A.ev.load && J.gr) A.fast = { to: A.ev.load, r: J.gr * (close < 1.3 ? 1.12 : 1) }; // 收球、停步加快，起跳到出手維持真人速度；有人撲過來收得更快
  // 玩家按投籃到離地太久的動作（多半是跑動中停下來的那幾種）：只加快收球、停步那一段，離地之後照真人速度
  if (isUser(p) && !p.forceJS && !globalThis.OLDSHOT && A.ev.off != null && A.ev.off < A.ev.rel) { const F = A.fast || { to: A.ev.load || A.ev.off - 2, r: 1 }, seg = Math.max(0, F.to - A.from) / 30 / A.spd / F.r; A.fast = F; const over = secTo(A, 'off') - 0.32; if (over > 0.01 && seg > 0.05) F.r *= seg / Math.max(seg * 0.6, seg - over); else if (F.r === 1) A.fast = null; }
  if (!p.forceJS) A.rangeForm = rangeShot(A, d, tag);
  const rT = secTo(A, 'rel'); p.sh = { t: 0, T: rT, R: rT + LATE, up: null, range:d, deep:d>NORMAL_RANGE, win:shotWindow(p,d,three,v>2) }; if (isUser(p)) setZone(p.sh); if (globalThis.CAL) p.est = calShot(p, d, three); notifyShot(p);
}
const LATE = 0.12; // 甜蜜點的正中央＝手舉到最高、球離開手的那一刻。動作照自己的速度做完、不等手指；力道條在那之後還留 0.12 秒，晚一點點放開也算得到
// 弧形力道條：小籃球沿著弧線往上跑，在綠色區放開
function setZone(q){
  $('meter').classList.toggle('deep',!!q.deep);
  $('meter').classList.remove('flash');setMeter(0);
  markZone(q);
}
function markZone(q){
  const [a,b]=meterRange(q);
  $('mz').setAttribute('stroke-dasharray',`0 ${a*100} ${(b-a)*100} 200`);
}
function setMeter(u) { u = clamp(u, 0, 1); $('mf').setAttribute('stroke-dasharray', `${(u * 100).toFixed(2)} 200`); const a = (-38 + 76 * u) * D2R; $('mb').setAttribute('transform', `translate(${(-40 + 84 * Math.cos(a)).toFixed(2)} ${(64 - 84 * Math.sin(a)).toFixed(2)}) rotate(${(u * 300).toFixed(0)})`); }
// 上籃片段：along／right＝出手時身體相對籃框的位置（沿路線方向／路線右側）、yaw＝出手時身體朝向相對路線
const LU = { lu1: { from: [15, 32], along: -0.10, right: 0.58, yaw: 91, rate: 1.14, smax: 1.4 }, lu2: { from: [12, 34], along: -0.74, right: 0.10, yaw: 44, rate: 1.32, smax: 1.45 }, lu3: { from: [13, 40], along: 0.42, right: 0.30, yaw: -51, rate: 1.2, smax: 1.35 } };
// 整段動作（收球、兩步、起跳、出手、落地）的上籃與灌籃：站位與朝向直接從動作本身算；ra／rr＝出手點離籃框（沿路線、往路線左邊）
const GL = { gl1: { from: [6, 22], rate: 1.2, ra: 0.76, rr: 0.3 }, gl2: { from: [4, 16], rate: 1.24, ra: 0.78, rr: 0.26 }, gl3: { from: [8, 19], rate: 1.14, ra: 0.8, rr: 0.16 }, gl5: { from: [5, 17], rate: 1.14, ra: 0.76, rr: 0.3 }, gl6: { from: [6, 19], rate: 1.2, ra: 0.78, rr: 0.26 }, gl7: { from: [6, 22], rate: 1.12, ra: 0.76, rr: -0.3, left: true }, gl8: { from: [20, 22], rate: 1.2, ra: 0.52, rr: 0 },
  gd1: { from: [6, 17], rate: 1.12, ra: 0.02, rr: 0 }, gd2: { from: [6, 15], rate: 1.12, ra: 0.02, rr: 0, left: true }, gd3: { from: [6, 16], rate: 1.12, ra: 0.02, rr: 0 }, gd4: { from: [5, 16], rate: 1.12, ra: 0.02, rr: 0 }, gd5: { from: [6, 16], rate: 1.12, ra: 0.02, rr: 0, two: true }, gd6: { from: [6, 20], rate: 1.14, ra: 0.02, rr: 0, two: true }, gd7: { from: [4, 5], rate: 1.15, ra: 0.02, rr: 0, two: true } }, _glp = {};
const glOf = n => { const j = db.by[n] && db.by[n].j; return j ? { from: j.fr, rate: j.rt, ra: j.ra, rr: j.rr, two: !!j.two, lh: !!j.lh } : GL[n]; };
function glParam(name) {
  if (_glp[name]) return _glp[name]; const g = glOf(name), c = db.by[name], f0 = c.s + (g.from[0] + g.from[1] >> 1), rel = Math.round(c.s + c.i.rel), D_ = db.rootDelta(f0, rel, false, {}), a = db.palmAt(rel, false, g.left || g.lh ? 0 : 1, new Float32Array(3)), b = g.two ? db.palmAt(rel, false, 0, new Float32Array(3)) : a, px = (a[0] + b[0]) / 2, pz = (a[2] + b[2]) / 2, cs = Math.cos(D_.yaw), sn = Math.sin(D_.yaw), qx = cs * px + sn * pz, qz = -sn * px + cs * pz, l = hyp(D_.x, D_.z), still = l < 0.35, ux = still ? sn : D_.x / l, uz = still ? cs : D_.z / l;
  return _glp[name] = { ...g, still, along: -(qx * ux + qz * uz + g.ra), right: -(-qx * uz + qz * ux - g.rr), yaw: wrap(D_.yaw - Math.atan2(ux, uz)) / D2R };
}
const luOf = n => LU[n] || glParam(n);
// 騰空往前飛多遠：助跑越快飛越遠。片段自己的位移只管助跑那兩步，起跳點＝出手點往回推這段距離（從罰球線起步就真的是跨兩大步、飛過去）
function flyPlan(p, name, hs, spd, dunk, b = 0) {
  const c = db.by[name], i = c.i; if (i.off == null || i.rel == null) return null; const off = Math.round(c.s + i.off), D_ = db.rootDelta(Math.max(c.s, off - 3), Math.min(off + 1, c.e - 1), false, {}), vn = hyp(D_.x, D_.z) / 4 * 30 * spd * p.A.k, v0 = speedOf(p);
  return { T: Math.max(0.12, i.land != null ? p.A.an.airSec(i, i.rel, hs, spd, dunk) : (i.rel - i.off) / 30 / spd * Math.sqrt(hs)), v: clamp(v0 * (0.74 + 0.14 * b) + 0.35, Math.max(1.2, vn * 0.8), Math.max(1.3, Math.min(vn + 1.6 + 1.2 * b, dunk ? 5.3 : 4.4))), v0, spd };
}
function pathPlan(p, name, mir, rim, U, fly) { // 算出從現在位置到起跳點、出手點的路線、最合適的切入幀與步幅
  const sg = mir ? -1 : 1, jj = db.by[name].j; if (jj && jj.rvs) rim = V3(rim.x - Math.sign(rim.x) * 0.10, RIM_H, -Math.sign(p.pos.z || 1) * 0.92); // 反手：從籃下鑽過去，在籃框另一側將近一公尺、籃板前面放手，球往回往上打板進
  let ux = rim.x - p.pos.x, uz = rim.z - p.pos.z, l = hyp(ux, uz) || 1, T; ux /= l; uz /= l;
  for (let i = 0; i < 4; i++) { const rx = -uz * sg, rz = ux * sg; T = { x: rim.x + ux * U.along * p.scale + rx * U.right * p.scale, z: rim.z + uz * U.along * p.scale + rz * U.right * p.scale }; ux = T.x - p.pos.x; uz = T.z - p.pos.z; l = hyp(ux, uz) || 1; ux /= l; uz /= l; }
  const c = db.by[name], rel = Math.round(c.s + (c.i.rel ?? c.i.apex)), off = fly ? Math.round(c.s + c.i.off) : rel, FM = fly ? fly.v * fly.T : 0, vd = fly ? Math.max(1.6, fly.v0 * 0.86) : 0, an = p.A.an, D_ = {}; let best = null;
  for (let f = c.s + U.from[0]; f <= c.s + U.from[1]; f++) { db.rootDelta(f, off, mir, D_); const n = Math.max(0.2, hyp(D_.x, D_.z) * p.A.k), base = an.poseCost(f, mir) * 0.05 + (f - c.s - U.from[0]) * 0.002;
    if (!fly) { const sc = l / n, e = Math.log(sc), cost = e * e * 9 + base; if (!best || cost < best.cost) best = { cost, f: f - c.s, sc, n, fast: 1, F: 0 }; continue; }
    // 助跑和騰空要分到多少距離：步幅不要拉太大、助跑速度接近現在的速度、起跳後的速度也接得上（不會煞停再飛出去）
    for (let q = 1; q >= 0.3; q -= 0.1) { const F = clamp(FM * q, 0.05, Math.max(0.05, l - 0.25)), lg = Math.max(0.05, l - F), sc = lg / n, e = Math.log(sc), vg = lg / Math.max(0.1, (off - f) / 30 / fly.spd), fast = clamp(vd / vg, 0.94, 1.3), a = Math.log(vg * fast / vd), b = Math.log(Math.max(0.3, F / fly.T) / Math.max(1.2, Math.min(vd * 0.82, fly.v))), cost = base + e * e * 7 + a * a * 2.2 + b * b * 1.5 + (FM - F) * 1.3; if (!best || cost < best.cost) best = { cost, f: f - c.s, sc, n, fast, F }; } }
  const F = best.F; return { ...best, T, tk: fly ? { x: T.x - ux * F, z: T.z - uz * F } : null, yaw: Math.atan2(ux, uz) + U.yaw * D2R * sg, dist: l, ux, uz };
}
// 上籃的完整規劃：先決定跳多高（滯空多久），再決定飛多遠
function layPlan(p, n, mir, rim, U, cd) { const rate = U.rate * (0.96 + 0.04 * p.sta), hs = U.float ? 1.6 * p.jmp : layHop(p, n, p.jmp * (cd < 1.2 ? 1.07 : cd > 3 ? 0.97 : 1) * (0.93 + 0.07 * p.sta), U.rate), P = pathPlan(p, n, mir, rim, U, U.float ? null : flyPlan(p, n, hs, rate, false)); P.hs = hs; P.rate = rate; return P; }
// 在球回手前就記住收球意圖。急停、往後拉、半推拋投各有獨立的進入條件。
function shotRead(p) {
  if (!p || p.post || p.forceLU || p.forceDK || p.forceStyle || p.forceJS || p.sbShot) return null;
  const d = distB(p), B = toRim(p), v = speedOf(p), toward = p.vel.x*B.x + p.vel.z*B.z;
  // 手勢優先於前一招和殘留的跑速，包含急停反向的第一格。
  if (isUser(p) && d > 1.35 && stickTo(p, B) < -.55) return 'fade';
  if (p.lastMove === 'spin' && p.lastMoveT > 0 && d > 1.65 && d < 4.6 && toward > -.5) return 'spin';
  if (isUser(p)) {
    // 按鍵時記住助跑和角度，等運球回手時再判斷體力、落腳距離和護框者。
    if ((inp.sprintHeld || inp.b3 || inp.dashNew) && p.canDunk && d<1.35 && v<2.15) return 'stand';
    if ((inp.sprintHeld || inp.b3 || inp.dashNew) && p.canDunk && p.sta > .28 &&
        d > 1.35 && d < 5.7 && toward > 1.6 && toward > v*.62) {
      const straight = Math.abs(p.vel.x*B.z-p.vel.z*B.x) < 1.5;
      return d >= 3.45 && straight && v > 4.25 && Math.abs(stickSide(p,B)) <= .5 ? 'tom' : 'two';
    }
    if (p.drib && d > 3.7 && d < 7.8 && inp.mag < .22 && toward > 2.1) return 'pull';
    if (!inp.sprintHeld && p.drib && d > 3.2 && d < 6.5 && (keys.KeyF || (inp.mag >= .45 && inp.mag < .72)) && stickTo(p, B) > .82) return 'float';
  } else if (d>1.9 && d<6.8) {
    const [guard,gap]=nearestOpp(p);
    const read=midrangeRead(p,guard,gap,d,basketX(p.team));
    if(read)return read;
    if (p.drib && toward > 1.45 && d > 3.3 && d < 6.4) {
      const g = rimGuard(p);
      if (g && g.blk > 1 && distB(g, p.team) < 2.35) return d > 5.25 && gap > 1.6 ? 'pull' : 'float';
    }
  }
  return null;
}
function startShot(p, read = shotRead(p), cut = null, post = null) {
  if (!canAct(p) || ball.holder !== p) return;
  // A post dribble can still be on the floor when the shot button
  // goes down. Capture the requested shoulder now. Releasing the stick
  // during the bounce must not turn the hook into a turnaround jumper.
  if(p.post && isUser(p) && !post){
    const dir=toRim(p);
    post={step:stickTo(p,dir)>.6, side:inp.x*dir.z-inp.z*dir.x};
  }
  // Read the lane once, at the button press. A final dribble can take
  // another metre and turn a long approach into a short two-foot plant.
  if (!cut && (read==='tom' || read==='two' || !read && !p.post && !isUser(p) &&
        distB(p)<5 && hasDunkReach(p))) cut=dunkCut(p);
  if (p.A.bl.fly) {
    const drive = !p.post && (!read || read==='spin' || read==='float') &&
      distB(p)<5.7 && p.vel.dot(toRim(p))>Math.max(1.6,speedOf(p)*.62);
    // Keep the speed at the button press, before waiting for the bounce.
    const approachVelocity=read==='pull'?{x:p.vel.x,z:p.vel.z}:null;
    // 按下就加快最後一拍。跳投保留快速起手，切入則在最後一步同步
    // 減速、迎球，別在回彈球還低於腰部時強行切進舉球動作。
    const quick = isUser(p) && !globalThis.OLDSHOT;
    if (quick) p.A.bl.rush = 2.1;
    p.queue = { fn: () => startShot(p, read, cut, post), read, drive, power:!!cut, approachVelocity, t: p.post ? (quick ? .2 : .42) : cut ? .52 : quick && !drive ? .12 : .24, age:0, shot:true };
    return;
  } // 球還在地上彈：等球回到手上再收球出手
  const d = distB(p), [nd0, cd] = nearestOpp(p), bx = basketX(p.team), B = V3(bx - p.pos.x, 0, -p.pos.z).normalize(), v = speedOf(p), toward = p.vel.x * B.x + p.vel.z * B.z;
  // Under the cylinder there is no runway for the low-post spin
  // or the retreat in a turnaround. Finish around the outside shoulder
  // on the planted base, including a last dribble that crossed the rim.
  if(p.post && (d<.96 || d<1.85 && post?.step)){
    p.post=p.postPick=null;
    return closeShot(p);
  }
  if (read === 'fade') return d<.87 ? closeShot(p) : jumpShot(p, true);
  if (stepThrough(p)) return;
  if (p.post && post?.step && dropStep(p)) return;
  if (p.post) {
    const lat=post ? post.side :
      p.postPick==='hook' || !p.postPick && Math.random()<.6 ? (Math.random()<.5 ? 1 : -1) : 0;
    p.post=p.postPick=null;
    if(Math.abs(lat)>.4 && d<4.4)return hookShot(p,Math.sign(lat));
    return jumpShot(p,true,true);
  }
  if (read === 'pull') return jumpShot(p, false, false, true);
  if ((read === 'two' || read === 'tom') && d > 1.35 && toward > 1.6) return layup(p, read, cut);
  if (read === 'spin' && d > 1.55) return layup(p, read);
  if (read === 'float' && d > 2.85) return layup(p, read);
  const wantBack = isUser(p) ? (inp.mag > 0.5 && inp.x * B.x + inp.z * B.z < -0.5) : (!smart(p) && cd < 1.2 && v < 1.5 && Math.random() < 0.3);
  if (d < 1.9 && toward < 2 || d < 1.35) return closeShot(p,null,read==='stand'||read==='tom'||read==='two');
  if (isUser(p) && inp.sprintHeld && d >= 5.7 && d < 8.8 && toward > 3.2 && toward > v * .75 && p.drib && S.trans && S.trans.team === p.team && rimOpen(p)) return layup(p,null,cut);   // 快攻、前面沒有人、按著加速：一路攻到底上籃，不要在三分線附近急停跳投
  if (d < 5.7 && toward > 1.6 && toward > v * 0.62) return layup(p, null, cut); if (d < 6.8 && p.floatSk > 1 && !(isUser(p) && inp.sprintHeld) && toward > 2.2 && toward > v * 0.8 && p.drib && rimGuard(p) && cd > 0.8) return layup(p); // 籃下有人守：老遠就高拋
  jumpShot(p, wantBack && v < 2.4);
}
// 離籃框還太遠、收球兩步搆不到：先照原本速度再運一兩步，距離剛好才收球起跳（不會劈腿跨大步）
// 上籃要跳多高：讓出手那一刻球到得了籃框旁邊（不會從籃框下面往上丟）
function layHop(p, name, base, spd = 1.15) { const c = db.by[name], ht = c.j ? c.j.ht : 2.9, an = p.A.an; if (!ht || !c.i || c.i.rel == null) return base; const o = db.ball(Math.round(c.s + c.i.rel) - 1, false, {}); if (!(o.y > 0.5)) return base; const want = ht + (p.jmp - 1) * 0.35 - (1 - p.sta) * 0.06 - o.y * p.A.k, a = an.hopLift(name, 'rel', 1, spd), b = Math.max(0.05, an.hopLift(name, 'rel', 2, spd) - a); return clamp(1 + (want - a) / b, base * 0.8, Math.max(base * 0.8, 0.72 * p.jmp / Math.max(0.05, an.airPeak(name, spd)))); }
function approach(p, P, fn) { if (P.sc <= 1.42 || P.dist<2.9 || !p.drib || (p.appr && p.appr.t > 0.75)) { p.appr = null; return false; } if (!p.appr) p.appr = { t: 0 }; p.appr.fn = fn; p.appr.x = P.ux; p.appr.z = P.uz; return true; }
// 籃下有沒有人守：離籃框最近、站在我和籃框之間（或正要跳起來封）的防守者
// 正前方有沒有「人牆」（0～1）：站在我和籃框之間、身體擋在路線上、來得及跳的防守者。灌籃看這個數字。
// 原本灌籃的命中率只看「最近的人多近」，而且被貼住也有九成二：補防的人都站到框前面了，還是照樣灌進去
function rimWall(p) {
  const bx = basketX(p.team), d = distB(p) || 1, ux = (bx - p.pos.x) / d, uz = -p.pos.z / d; let w = 0;
  for (const q of opp(p)) {
    if (downed(q) || !solid(q)) continue; const dx = q.pos.x + q.vel.x * 0.12 - p.pos.x, dz = q.pos.z + q.vel.z * 0.12 - p.pos.z, a = dx * ux + dz * uz, l = Math.abs(dx * uz - dz * ux), r = hyp(q.pos.x - bx, q.pos.z); if (a < 0.12 || a > d + 0.45) continue;
    const k = smooth(1.0, 0.35, l) * smooth(3.3, 2.2, r) * (q.slowT > 0.15 || q.landT > 0 ? 0.45 : 1) * clamp(0.72 + 0.28 * q.blk + (q.H - p.H) * 1.1, 0.6, 1.15); w = Math.max(w, k) + Math.min(w, k) * 0.35;
  }
  return Math.min(1, w);
}
// 這個人敢不敢、能不能在人前面灌：衝框的人和彈性好的長人可以，其他人看到有人就改上籃
const postering = p => clamp(0.42 + (p.slash ? 0.24 : 0) + (p.jmp - 1) * 1.2 + (p.role >= 3 ? 0.1 : 0), 0.3, 0.86);
function rimGuard(p) { const bx = basketX(p.team), d = distB(p); let best = null, bd = 9; for (const q of opp(p)) { if (downed(q)) continue; const r = hyp(q.pos.x - bx, q.pos.z), a = hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z); if (r < 2.4 && r < d + 0.3 && a < d + 1 && r < bd) { bd = r; best = q; } } return best; }
// 挑上籃方式：先看狀況（前面有沒有人、籃下有沒有大個子、角度、速度、快攻），再從這位球員自己的幾招裡挑最接得上目前腳步的
// 拋投：從現在的位置跑一兩步就出手，離籃框 2.2～4.9 公尺，不會跑到籃下才拋
function floatU(p, n, d) { let U = luOf(n); if (p.floatSk > 1.1) U = { ...U, from: [U.from[0] + 3, U.from[1] + 2] }; const c = db.by[n], f0 = c.s + (U.from[0] + U.from[1] >> 1), D_ = db.rootDelta(f0, Math.round(c.s + c.i.rel), false, {}); return { ...U, along: -clamp(d - hyp(D_.x, D_.z) * p.A.k, 2.5, 4.8) / p.scale, right: 0, float: true }; }
const NOBAG = { euro: 1, clutch: 1, rev: 1, float: 1 };
function pickLayup(p, rim, lat, user, cd) {
  const v = speedOf(p), bx = rim.x, left = Math.abs(lat) < 0.7 ? p.A.hand === 0 : lat < 0, d = distB(p), g = nearestOpp(p)[0], ux = (bx - p.pos.x) / d, uz = -p.pos.z / d, ahead = opp(p).some(q => { const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, f = dx * ux + dz * uz; return f > 0.5 && f < 2.6 && Math.abs(dx * uz - dz * ux) < 0.8; }), side = Math.abs(p.pos.z) > Math.abs(bx - p.pos.x) * 1.3, L = [], add = (n, w) => { if (n) L.push([n, w]); };
  if (user && !p.forceLU) { const e = euroPick(p, rim, ux, uz); if (e) return e; }
  const own = sig(p, 'lA'), rg = rimGuard(p), rd = rg ? hyp(rg.pos.x - bx, rg.pos.z) : 9, across = user && inp.mag > 0.5 && Math.sign(inp.z) === -Math.sign(p.pos.z) && Math.abs(p.pos.z) > 0.7; let flt = null;
  if (own) {
    const big = rg && (rg.role >= 3 || rg.blk > 1.1), B = sig(p, 'lB'), bs = db.by[B].j.bs, br = !rg && cd > 2, cutIn = ahead && v > 2.6; add(own, 0); // 招牌上籃
    const bag = user ? NOBAG : p.bag; if (bs === 'gl2') add(B, (cutIn ? -1.0 : 0.3) - (bag.euro - 1) * .3); else if (bs === 'gl5') add(B, v < 3.4 || cd < 0.8 ? -0.5 : 0.3); else add(B, 0.1); // 有人擋在前面用歐洲步、被貼住用雙腳硬上
    add(sig(p, 'lC'), rg && rd < 1.9 ? -0.75 + (p.slash ? -0.25 : 0) - (p.handle - 1) * 0.4 - (bag.clutch - 1) * .3 : (br ? 0.5 : 0.8) - (bag.clutch - 1) * .3); // 有人守在籃下：先拉桿閃開
    if (side || across) add(sig(p, 'lR'), (across ? -1.2 : rg && rd < 2 ? -0.7 : -0.1) - (bag.rev - 1) * .3); // 從側邊、底線切進來：從籃下繞到另一側反手放
    flt = sig(p, 'lF'); if (flt && d > 3.0 && !(user && inp.sprintHeld) && (rg && rd < d - 0.9 || p.floatSk > 1 && cd > 0.9)) add(flt, (big ? -1.3 : -0.55) - (p.floatSk - 1) * 2.2 - smooth(3.4, 4.6, d) * 0.5 - (bag.float - 1) * .25); // 籃下有大個子：不進去，老遠就把球高高拋過他的手
    if (side) add('lu2', 1.2);
  } else { add('gl1', 0); add('gl6', 0.25); if (v > 3.6 && cd > 0.8) add('gl7', -0.35); if (ahead && v > 2.6) add('gl2', -0.9); if (v < 3.4 || p.role >= 3 || (g && cd < 0.8)) add('gl5', p.role >= 3 ? -0.5 : -0.1); if (side && !user) add('gl3', 0.1); if (Math.abs(lat) < 1.3 && Math.abs(bx - p.pos.x) > 1.5) add('lu2', 0.2); }
  if (p.forceLU) { L.length = 0; add(sig(p, p.forceLU) || p.forceLU, 0); }
  let best = null; for (const [n, w] of L) { if (!db.by[n]) continue; const j = db.by[n].j, U = /^lF/.test(n) ? floatU(p, n, d) : luOf(n), mir = j && j.rvs ? lat > 0 : left !== !!U.left, P = layPlan(p, n, mir, rim, U, cd), c = P.cost + w + rand(0, 0.7) + (U.float || d < 2.4 ? 0 : Math.max(0, clamp(v * 0.36, 0.5, 1.7) - P.F) * 2.2); if (P.sc > 1.42 && p.drib ? c > 90 : false) continue; if (!best || c < best.c) best = { c, n, mir, U, P }; } return best;
}
// 依實際摸高和剩餘體力決定能否到框。按鍵提示和收球使用同一個判定。
function hasDunkReach(p) {
  const available = p.runLift - .145*(1-smooth(2.4,4.7,speedOf(p))) - .14*(1-smooth(.28,.82,p.sta));
  return p.canDunk && RIM_H+.155-p.reach <= available && p.sta > .28 && speedOf(p) > 2.6;
}
// A lone rim protector can contest the dunk. Only switch to a layup
// if a body occupies the plant or a second defender shuts the lane.
// Availability and success are separate: lift, contact and ball
// deflections still apply even on a deliberate power finish.
function powerLane(p,standing=false) {
  const d=distB(p)||1, ux=(basketX(p.team)-p.pos.x)/d, uz=-p.pos.z/d;
  let bodies=0;
  for(const q of opp(p)) {
    if(downed(q)||!solid(q))continue;
    const dx=q.pos.x+q.vel.x*.10-p.pos.x, dz=q.pos.z+q.vel.z*.10-p.pos.z;
    const along=dx*ux+dz*uz, lateral=Math.abs(dx*uz-dz*ux);
    if(along<-.10 || along>d+.45 || lateral>.65)continue;
    if(++bodies>1 || !standing && d-along>1.06 && lateral<.48)return false;
  }
  return true;
}
function layup(p, read = null, cut = null) {
  const s = S.attack[p.team], bx = basketX(p.team), rim = V3(bx, RIM_H, 0), d = distB(p), cd = nearestOpp(p)[1], lat = p.pos.z * s, user = isUser(p); // lat>0：從進攻方的右側切入
  const rg = rimGuard(p), wideOpen = !rg && cd > 2;
  const power = read === 'two' || read === 'tom';
  const can = hasDunkReach(p) && ((user && power) || p.role>=2 || wideOpen && speedOf(p)>4.15);
  const over = user && (power || inp.sprintHeld) ? powerLane(p) : rimWall(p)<=postering(p)*(user?1:.8);
  const dunk = p.forceStyle || p.forceDK || (can && over && (user ? inp.sprintHeld : d < 5 && cd > (p.slash ? 0.55 : 0.75) && Math.random() < (wideOpen ? 0.72 : (p.slash ? 0.42 : 0.24) * (rg && rg.role >= 3 ? 0.75 : 1))));
  if ((dunk || power && can && over) && (!read || power) && !(p.appr && p.lupick)) return runDunk(p, read, cut);
  let K = p.appr ? p.lupick : null; p.reverse = !!(K && K.rev);
  if (read === 'float') {
    const n = sig(p, 'lF') || 'lF7', U = floatU(p, n, d), mir = !!p.lefty;
    K = { n, U, mir, P: layPlan(p, n, mir, rim, U, cd) };
  } else if (user && !p.forceLU && inp.mag > 0.5 && Math.abs(p.pos.x) > HX - 4.4 && Math.sign(inp.z) === -Math.sign(p.pos.z) && Math.abs(inp.z) > 0.35 && Math.abs(p.pos.z) > 0.8) { p.reverse = true; const n = sig(p, 'lR') || 'gl3', U = luOf(n), j = db.by[n].j, mir = j && j.rvs ? lat > 0 : lat < 0; K = { n, mir, U, rev: true, P: layPlan(p, n, mir, rim, U, cd) }; }
  else if (!K) { K = pickLayup(p, rim, lat, user, cd); if (!K) { p.appr = p.lupick = null; return jumpShot(p, false); } K.rev = !!(K.U && db.by[K.n].j && db.by[K.n].j.rvs); p.reverse = K.rev; } else { if (K.U.float) K.U = floatU(p, K.n, d); K.P = layPlan(p, K.n, K.mir, rim, K.U, cd); } // 還在靠近：沿用一開始選的方式
  const { n: name, mir, U, P } = K; p.lupick = K; if (approach(p, P, () => layup(p, read))) return; p.lupick = null; if (P.sc > 1.9) return jumpShot(p, false); if (p.reverse) { tutEv('reverse');  } if (p.drib) pickUp(p); p.released = false; p.shotKind = 'layup'; p.floater = !!U.float;  p.sh = null;
  const A = act(p, 'layup', name, { mir, from: P.f, key: 'rel', tgt: { x: P.T.x, z: P.T.z, yaw: P.yaw }, tk: P.tk, gain: 1.5, scale: clamp(P.sc, 0.74, 1.3), rate: P.rate, hs: P.hs, on: k => { if (k === 'rel' && !p.released && !A.scoop && ball.holder === p) releaseShot(p); if (k === 'land') p.landT = 0.2; } });
  A.leap = 1.1; if (P.tk) { A.fast = { to: A.ev.off, r: P.fast }; A.steer = 3.5; }
  A.maxWarp = 2.4;   // 照自己的步伐上籃，只容許修正一點點；以前上限 4，差太遠時人會被拉過去
  A.clutch = name===sig(p,'lC');
  p.clutched = false;
  A.to = Math.min(A.to, A.ev.land + 11); p.euro = null; finishMeter(p, A); notifyShot(p);
}
// 籃下：不跑動，雙腳起跳直接放進（或雙手灌籃）
function closeShot(p, st, requested=false) { p.floater = false;
  const bx=basketX(p.team),s=S.attack[p.team],cd=nearestOpp(p)[1];
  const rangeNow=distB(p),user=isUser(p);
  // A standing dunk needs a clear shoulder outside the cylinder and
  // a base already within reach. Holding sprint is a request for power,
  // never permission to drag a planted player to a different launch mark.
  const power=user && (requested || inp.sprintHeld);
  const base=rangeNow>.46 && rangeNow<.94*p.scale && (bx-p.pos.x)*s>-.10 &&
    speedOf(p)<2.15;
  const dk=!st && p.forceStyle || p.canDunk && base &&
    RIM_H+.17-p.reach<.76*p.jmp && p.sta>.3 && (user ? powerLane(p,true) : rimWall(p)<=postering(p)*.8) &&
    (user?power : cd>.7 && Math.random()<(cd>1.2?.26:.08));
  if(dk)return standDunk(p);
  if(p.drib)pickUp(p);
  p.shotKind='layup';p.released=false;p.sh=null;p.reverse=false;
  const fake=!st && cd<1.3 && !isUser(p) && Math.random()<.4;
  const pn=(!fake && !st && sig(p,'lP')) || 'gl8',U=glParam(pn),c=db.by[pn];
  const from=fake?6:pn==='gl8'?21:U.from[0]+1;
  // If the dribble has just returned, account for the last braking
  // step before choosing which side of the net the arm can rise on.
  const speed=speedOf(p);
  const brake=clamp(speed*speed/(2*Math.max(.18,rangeNow*.42)),10,24);
  const drift=.5*speed/brake;
  const front=(bx-p.pos.x-p.vel.x*drift)*s,lat=(p.pos.z+p.vel.z*drift)*s,range=hyp(front,lat);
  const bearing=s*Math.PI/2,turn=wrap(p.facing-bearing);
  // From the restricted area take the OUTSIDE shoulder past the net.
  // At zero distance there is no direction to the rim. Keep the
  // player's open shoulder (or their usual hand if facing square).
  const back=smooth(.03,-.29,front);
  const hand=Math.abs(lat)>.13 ? Math.sign(lat)*(back>.4?-1:1) :
    range<.8 && Math.abs(turn)>.42 ? -Math.sign(turn) : p.lefty ? -1 : 1;
  const mir=!!(U.lh || U.left)!==(hand<0);
  const open=1-smooth(.16,.94,range);
  const aim=Math.atan2(lat,Math.max(.14,front))*smooth(.02,.3,range)-hand*open*1.21;
  // An approach from behind the plane of the basket needs a pivot
  // towards the court while gathering, before the arm starts to rise.
  const pivot=clamp(1.92-front*1.35-Math.max(0,Math.abs(lat)-.42),1.75,2.78);
  const yaw=bearing+lerp(aim,-hand*pivot,back)+U.yaw*D2R*(mir?-1:1);
  // A standing finish has a vertical takeoff. Preserve its own weight
  // shift, but never pull the hips to an absolute launch point in air.
  const travel=db.rootDelta(c.s+from,Math.round(c.s+c.i.land),mir,{});
  const scale=Math.min(.8,.19/(hyp(travel.x,travel.z)*p.A.k+.035));
  const A=act(p,'layup',pn,{from,mir,key:'rel',tgt:{yaw},scale,gain:1.6,rate:1.2,
    hs:layHop(p,pn,.95*p.jmp,1.2),on:k=>{
      if(k==='rel' && !p.released && !p.clutched && ball.holder===p)releaseShot(p);
      if(k==='land')p.landT=.2;
    }});
  A.closeSide=Math.abs(lat)>.10 ? Math.sign(lat) : front<-.46 ? -hand : hand;
  A.plantBrake=brake;A.maxWarp=2;
  p.clutched=false;A.to=Math.min(A.to,A.ev.land+10);finishMeter(p,A);notifyShot(p);
}
function hookShot(p, side) { // side：沿著籃框方向的左(+)右(-)側出手
  const bx = basketX(p.team), yaw = dirTo(p, bx, 0), mir = side < 0; if (p.drib) pickUp(p); p.shotKind = 'hook'; p.released = false; p.sh = null; p.fade = false; act(p, 'shoot', 'lu4', { mir, from: 30, key: 'rel', tgt: { yaw: yaw + (mir ? -1 : 1) * 52 * D2R }, gain: 1.7, rate: 1.35, scale: 0.55, on: k => { if (k === 'rel' && !p.released && ball.holder === p) releaseShot(p); if (k === 'land') p.landT = 0.2; } });
  p.act.layup=true;p.act.attack=S.attack[p.team];finishMeter(p,p.act);
  notifyShot(p);
}
// 球的路徑由程式指定（籃下放球、灌籃）：手和手臂用 IK 跟著球
function handPath(p, hand, fn) { p.A.bl.m = 'path'; p.A.bl.src = 'p'; const c = V3(); p.A.path = (dt, q) => { const A = p.A, an = A.an, y = an.root.yaw, sn = Math.sin(y), cs = Math.cos(y), k = A.k, P = A.body.P, r = fn(0, q), sh = (hand ? BN.RArm : BN.LArm) * 3, sd = hand ? -1 : 1, U = BN.UpperChest * 3, lx = P[U] + sn * 0.33 * k, ly = P[U + 1] - 0.18 * k, lz = P[U + 2] + cs * 0.33 * k, L = (A.aA + A.aB) * 0.96 + 0.06 * k; c.set(P[sh] + sn * 0.16 * k + cs * sd * 0.02, P[sh + 1] + L, P[sh + 2] + cs * 0.16 * k - sn * sd * 0.02); q[0] = lerp(lx, c.x, r.up); q[1] = lerp(ly, c.y, r.up) + Math.sin(r.up * Math.PI) * 0.05; q[2] = lerp(lz, c.z, r.up); if (r.done && !p.released && ball.holder === p) { p.pathRel = true; } return { l: hand ? r.two : 1, r: hand ? 1 : r.two, up: r.up }; }; }

// 第二次按球或點鞋可提早到收球期。把意圖交給該次收球或助跑，避免下個球權誤觸。
function requestClutch(p) {
  if (!p || ball.holder !== p || !isUser(p) || !(inp.b1Down || inp.dashNew || inp.b4Down)) return;
  const take = p.action === 'layup' && !p.released ? p.act :
    p.appr && p.lupick ? p.appr : p.queue?.drive ? p.queue : null;
  if (!take) return;
  take.clutch = true;
  inp.b1Down = inp.b4Down = inp.dashNew = false;
}
function resumeGather(p, q) {
  q.fn();
  if (q.approachVelocity && p.act?.pullUp) p.act.gatherVelocity=q.approachVelocity;
  if (!q.clutch) return;
  if (p.action === 'layup' && p.act) p.act.clutch = true;
  else if (p.appr && p.lupick) p.appr.clutch = true;
}
// 拉桿沿胸廓移動。先在持球側收低，另一手接穩才往外上方挑出。
// 使用剩餘滯空時間，晚按時縮短收球幅度，避免落地才出手。
function clutchLayup(p) {
  const A=p.A, {an,bl,body,k}=A, a=an.act, P=body.P, u=3*BN.UpperChest;
  const left=an.airLeft(a,an.f);
  if (!(left>.21)) return;
  const sn=Math.sin(an.root.yaw), cs=Math.cos(an.root.yaw);
  const x0=bl.x-P[u], y0=bl.y-P[u+1], z0=bl.z-P[u+2];
  // Some run-ups leave the last bounce below the hip at take-off.
  // Finish gathering it before asking the far hand to come across.
  if (a.clutch && y0<-.40*k && left>.5 && a.ev.rel-an.f>2) return;
  const side=x0*cs-z0*sn, front=x0*sn+z0*cs;
  const start=[0,1].map(h=>{
    const v=A.palm(h,[0,0,0]);
    const x=v[0]-bl.x,y=v[1]-bl.y,z=v[2]-bl.z,d=Math.max(.001,Math.hypot(x,y,z));
    return {x:(x*cs-z*sn)/d,y:y/d,z:(x*sn+z*cs)/d,d};
  });
  // The first palm is selected once, from the real take-off grip. A
  // late change of mind leaves time for a same-hand scoop only.
  const source=Math.abs(start[0].d-start[1].d)>.03 ? +(start[1].d<start[0].d) :
    Math.abs(side)>.08 ? +(side<0) : A.hand;
  // A fingertip can brush the rising bounce while the guide palm is
  // closer. Wait for the carrying hand before starting the exchange.
  if(a.clutch && left>.50 && a.ev.rel-an.f>2 && start[source].d>.18*k)return;
  // A floater has a shorter flight even when the input came early.
  // Allow time to show the ball and pull it back before the final reach.
  // The plant and landing are already timed to the running clip.
  // Complete the second lift near its release, before the hips carry
  // the shooting shoulder under the hoop. Leave time for a late tap.
  const flight=an.airLeft(a,a.ev.off);
  const beat=left-Math.max(.3*flight,an.airLeft(a,a.ev.rel)-.022);
  // A high show of the ball needs a longer dip than a low gather.
  const dip=.402+.086*smooth(.16,.64,y0/k);
  const T=Math.min(.54,left*(.88-.08*smooth(.36,.55,left)),Math.max(dip,beat));
  const depth=smooth(.19,.315,T);
  const hand=T<.32?source:1-source;
  const sign=hand?-1:1,sh=3*(hand?BN.RArm:BN.LArm);
  const lift=depth*clamp(.33*k-y0,0,clamp(.22*k-y0,.14*k,.305*k));
  const bottom=lerp(y0,Math.min(y0,-.085*k),depth);
  const load=.20*smooth(0,.06,lift)+.045*smooth(.14,.305,lift/k);
  // A high show has farther to travel before crossing the chest.
  // Give the dip some of the second lift, on the same airtime.
  const low=.49+.016*smooth(.15,.34,y0/k);
  let glassSide=0;
  a.scoopHand=source;
  a.finishHand=hand;
  const grips=a.scoopGrip=[{},{}];
  a.palms ||= new Float32Array(8);
  a.palmsReady=true;
  for(let h=0;h<2;h++){
    const i=h?39:27;
    a.palms.set(body.D.subarray(i/3*4,i/3*4+4),h*4);
    // Carry the wrist and the elbow plane through the mid-air change.
    grips[h].offset=[P[i]-P[i-6],P[i+1]-P[i-5],P[i+2]-P[i-4],
                     P[i-3]-P[i-6],P[i-2]-P[i-5],P[i-1]-P[i-4]];
  }
  const bx=basketX(p.team),lead=3*(source?BN.RArm:BN.LArm);
  let elapsed=0;
  p.clutched=a.scoop=true;
  a.carrySide=null;
  tutEv('clutch');
  if(p.sh && !p.sh.tap && p.sh.up==null){p.sh.T=p.sh.t+T;p.sh.R=p.sh.T+LATE}
  // The new scoop starts at the displayed centre, which already
  // includes the clearance from the ribs. Don't add that offset twice.
  A.bo.fill(0);
  bl.m='path'; bl.src='p'; bl.ox=bl.oy=bl.oz=0;
  A.path=(dt,q)=>{
    elapsed+=dt;
    const t=a.scoopT=clamp(elapsed/T,0,1);
    const peak=smooth(0,Math.max(.01,load),t);
    const down=smooth(load,low,t),across=smooth(.12,.78,t);
    // Leave the fingertips on a rising tangent, without freezing at
    // either end of the pump. Keep the path in the rotating chest frame.
    const v=clamp((t-low)/(1-low),0,1),up=v*v*(2.33-1.33*v);
    const s=Math.sin(an.root.yaw),c=Math.cos(an.root.yaw);
    const lateral=lerp(side,sign*.148*k,across);
    const reach=lerp(front,.42*k,smooth(0,.42,t))+.026*k*Math.sin(t*Math.PI);
    const pocket=lerp(y0+lift*peak,bottom,down);
    const dx=s*reach+c*lateral,dz=c*reach-s*lateral;
    const drive=.313*k,rise=.604*k;
    q[0]=lerp(P[u]+dx,P[sh]+s*drive+c*sign*.078*k,up);
    q[1]=lerp(P[u+1]+pocket,P[sh+1]+rise,up);
    q[2]=lerp(P[u+2]+dz,P[sh+2]+c*drive-s*sign*.078*k,up);
    // As the chest rises through a high gather, show the ball out
    // in front. Folding the carrying wrist hard into the shoulder
    // forces the elbow to turn over in a single frame.
    if(t<.52){
      const x=q[0]-P[lead],y=q[1]-P[lead+1],z=q[2]-P[lead+2];
      const gap=Math.max(0,.404*k-Math.sqrt(x*x+y*y+z*z));
      const out=Math.min(.12*k,gap)*smooth(0,.155,t)*smooth(.52,.29,t);
      q[0]+=s*out;q[2]+=c*out;
    }
    const r=hyp(q[0]-bx,q[2]);
    // A low scoop needs room for the rising ball as well as the rim.
    // Roll out on the shooting side during the second lift, while the
    // wrist still follows the ball. The airborne body keeps its line.
    const room=RIM_R+BALL_R+.065+.18*clamp(RIM_H-q[1],0,.93);
    if(r<room && t>.45){
      const u=smooth(.39,.07,r);
      const mx=q[0]-bx+(P[sh]-bx)*u,mz=q[2]+P[sh+2]*u;
      const d=hyp(mx,mz)||1;
      const w=smooth(.45,.98,t);
      q[0]+=w*(room*mx/d-(q[0]-bx));
      q[2]+=w*(room*mz/d-q[2]);
    }
    // On a diagonal lift the shoulder can catch the pocket from
    // behind. Keep the elbow open during the rise below the rim;
    // yield back to the rail clearance well before the release.
    if(t>.52 && t<.98 && q[1]<RIM_H-.25){
      const d=hyp(q[0]-P[sh],q[1]-P[sh+1],q[2]-P[sh+2]);
      const out=clamp(.412*k-d,0,.129*k)*smooth(.52,.71,t)*smooth(.98,.82,t)*
        smooth(RIM_H-.25,RIM_H-.42,q[1]);
      q[0]+=s*out;q[2]+=c*out;
    }
    // Roll the second lift away from the lower edge of the board.
    if(t>.58){
      const hint=P[sh+2] || -s*sign;
      glassSide=curveScoop(q,bx,smooth(.58,.96,t),glassSide,hint);
    }
    if (t>=1 && ball.holder===p && !p.released) p.pathRel=true;
    for(let h=0;h<2;h++){
      const g=grips[h],a0=start[h],finish=h===hand;
      const entry=smooth(0,.30,t),roll=finish?smooth(.33,.87,t):0;
      const turn=finish && source===hand ? smooth(0,.62,t):roll;
      // A cross-body gather can start with the pad opposite its
      // finishing normal. Roll below the ball instead of interpolating
      // through its centre and flipping the wrist in a single tick.
      const x=(h?-1:1)*(.85-.65*turn),y=-.43-.49*turn,z=-.32-.10*turn;
      const dot=(a0.x*x+a0.y*y+a0.z*z)/Math.hypot(x,y,z);
      const arc=entry*(1-entry)*3.4*smooth(-.48,-.94,dot);
      const side=lerp(a0.x,x,entry);
      const under=lerp(a0.y,y,entry)-arc;
      const back=lerp(a0.z,z,entry);
      const len=Math.max(.001,Math.hypot(side,under,back));
      g.x=(c*side+s*back)/len;g.y=under/len;g.z=(c*back-s*side)/len;
      g.w=h===source?1:smooth(0,.32,t);
      if(!finish)g.w*=1-smooth(.49,.73,t);
    }
    return {grips};
  };
}


// ================= 灌籃 =================
// Keep the spoken category separate from the menu order. Numeric key
// "360" comes first in Object.keys even when it was declared fourth.
const dunkVoice=['one','two','windmill','360','reverse'];
const DUNKS = {
  one: ['單手伸展扣籃',7,'reach'], two: ['雙手暴扣',7.4,'power'],
  tom: ['單手戰斧',8,'tom'], sideTom: ['側身戰斧',8.3,'sideTom'],
  twoTom: ['雙手戰斧',8.2,'twoTom'], clutch: ['空中拉桿扣籃',8.5,'clutch'],
  backOne: ['單手反身扣籃',8.4,'backOne'], reverse: ['雙手倒扣',8.3,'backTwo'],
  windmill: ['大風車',8.6,'windmill'], '360': ['360 轉身扣籃',9,'spin']
};
const dunkOrder=['one','two','tom','sideTom','twoTom','clutch','backOne','reverse','windmill','360'];
const TOMA = new Set([7, 42, 114, 125, 206, 421, 525].map(n => 'dD' + n));
const RIMV = s => V3(s * BASKET_X, RIM_H, 0);
import {dunkForm,gatherDunk,loadDunk} from './dunk-motion.js';
const dunkStyle={tom:'one',twoTom:'two',sideTom:'one',reach:'one',clutch:'one',power:'two',windmill:'windmill',spin:'360',backOne:'reverse',backTwo:'reverse'};
function dunkCut(p){
  const dist=distB(p),B=toRim(p);
  return {dist,lane:p.pos.z*S.attack[p.team]/(dist||1),speed:speedOf(p),
    across:isUser(p)?stickSide(p,B):0,hand:p.A.hand,lift:p.reach+p.runLift,
    spin:p.lastMove==='spin' && p.lastMoveT>0};
}
function dunkClip(p,form){
  const own=sig(p,'dD'),air=sig(p,'dE'),close=sig(p,'dP');
  switch(form){
    case 'tom':return TOMA.has(own)?own:'dD7';
    case 'sideTom':return own && db.by[own].j.lb==='one' ? own : 'dD7';
    case 'twoTom':return [own,air].find(n=>n && db.by[n].j.lb==='two') || 'dD34';
    case 'windmill':return [air,own].find(n=>n && db.by[n].j.lb==='windmill') || 'dD224';
    case 'backOne':return 'gd3';
    case 'backTwo':return air && db.by[air].j.lb==='reverse'?air:'dE15';
    case 'spin':return 'dE212';
    case 'reach':return own && db.by[own].j.lb==='one' && !TOMA.has(own)?own:'dD15';
    case 'clutch':return air && db.by[air].j.lb==='one'?air:'dE212';
    case 'power':return [close,own].find(n=>n && glOf(n).two) || 'gd6';
  }
}
function runDunk(p, read=null, cut=null) {
  const s=S.attack[p.team],rim=RIMV(s),lat=p.pos.z*s,requested=p.forceStyle;
  let K=p.appr && !requested && !p.forceDK ? p.dkpick : null;
  p.forceStyle=null;
  if(!K){
    const c=cut || dunkCut(p), [mark,space]=nearestOpp(p), helper=rimGuard(p);
    // A guard on the far block is not necessarily in the take-off lane.
    // Require an actual path toward the ball to rule out a free finish.
    const guard=helper && (rimWall(p)>.11 || space<1.55 || distB(helper,p.team)<1.16) ? helper : null;
    // The contest and test studio choose a named finish. In a game
    // choose from the actual lane, not the difficulty or a random label.
    const form=p.forceDK?null:requested?
      DUNKS[requested]?.[2] ?? 'reach':
      dunkForm(c,space,guard,distB(p),p.sta,p.lastDunk);
    const n=p.forceDK ? sig(p,p.forceDK)||p.forceDK : dunkClip(p,form);
    const U=glParam(n),left=Math.abs(lat)<.68?c.hand===0:lat<0;
    const style=dunkStyle[form] || db.by[n].j?.lb || (U.two?'two':'one');
    const under=guard || (space<1.7 && mark);
    const away=under && (under.pos.z-p.pos.z)*(rim.x-p.pos.x)+(under.pos.x-p.pos.x)*p.pos.z>0;
    const side=under && !U.two ? away : left;
    const mir=form ? side!==!!U.left : db.by[n].j ?
      (!!p.lefty)!==(Math.abs(lat)>2.2 && (lat<0)!==!!p.lefty && !U.two):
      U.two?lat<0:left!==!!U.left;
    K={n,U,mir,form,style};
  }
  const {n,U,mir,form,style}=K;
  const P=dunkPlan(p,n,mir,rim,U,form);
  p.dkpick=K;
  if(approach(p,P,()=>runDunk(p,read,cut)))return;
  p.dkpick=null;
  if(p.drib)pickUp(p);
  if(form)p.lastDunk=form;
  dunkGo(p,n,{mir,from:P.f,tgt:{x:P.T.x,z:P.T.z,yaw:P.yaw},
    tk:P.tk,scale:clamp(P.sc,.72,1.3),rate:U.rate},style,P,form);
}
// 收球時手還彎著的片段，讓手臂伸展補足距離。用站立摸高限制最高點，助跑另加少量高度。
function dunkHs(p, n, rate = 1, max = 2.7) {
  const peak = p.A.an.airPeak(n, rate);
  const cap = Math.min(p.runLift || 1.03, RIM_H + (glOf(n).two ? .21 : .19) - p.reach) / peak;
  return clamp(Math.min(dunkHop(p, n, rate, true), cap), .85, max);
}
const soar = p => smooth(4.0, 5.6, speedOf(p)) * smooth(2.9, 3.7, distB(p)) * clamp((p.jmp - 0.93) / 0.14, 0.3, 1),   // 衝得快、起跳得早：跳更高、飛更遠
  dunkPlan = (p, n, mir, rim, U, form) => { const b = soar(p), hs = Math.min(2.7,p.runLift / p.A.an.airPeak(n,U.rate), dunkHs(p, n, U.rate) + 0.05 * b);
    // Set the shoulder line before takeoff. On a reverse the body
    // turns away but the hips remain clear of the cylinder.
    const target = form==='backOne' ? {...U,along:-.335,right:.16,yaw:-164} :
      form==='backTwo' ? {...U,along:-.33,right:0,yaw:158} :
      form==='sideTom' ? {...U,along:-.625,right:0,yaw:55} :
      form==='twoTom' ? {...U,along:-.46,right:0} :
      form==='power' || n==='gd6' ? {...U,along:-.435,right:0,yaw:0} :
      form ? {...U,along:form==='windmill'?-.648:form==='clutch'?-.58:-.625,right:.015} : U;
    const P = pathPlan(p, n, mir, rim, target, flyPlan(p, n, hs, U.rate, true, b)); P.hs = hs; return P; };
function standDunk(p) { const own = sig(p, 'dS'), n = own || 'gd7', mir = !!(own && p.lefty), sg = mir ? -1 : 1, s = S.attack[p.team], yaw = dirTo(p, s * BASKET_X, 0), U = glParam(n), ux = Math.sin(yaw), uz = Math.cos(yaw), T = V3(s * BASKET_X + ux * U.along * p.scale - uz * sg * U.right * p.scale, 0, uz * U.along * p.scale + ux * sg * U.right * p.scale); p.forceStyle = null; if (p.drib) pickUp(p); dunkGo(p, n, { mir, from: own ? U.from[0] + 1 : 6, tgt: { x: T.x, z: T.z, yaw: yaw + U.yaw * D2R * sg }, rate: U.rate }, U.two?'two':'one', { T, ux, uz, hs: dunkHs(p, n, U.rate, 5.2) },U.two?'power':'reach'); }   // 原地起跳的片段滯空很短，要跳到手真的搆得到籃框上方（倍率上限放寬；空中的動作會照比例放慢，重力還是真的）——以前封頂在 2.7，只跳 40 公分，球自己飛到籃框上、手在下面追
// 要跳多高：讓扣下去那一格球真的在籃框上方（照這一段動作手的位置算，手往前伸、身體往前折就要跳更高）
function dunkHop(p, name, spd, dunk = false) { const y = RIM_H + 0.18, c = db.by[name], an = p.A.an, o = db.ball(Math.round(c.s + c.i.rel), false, {}); if (!(o.y > 0.5)) return an.hopFor(name, 'rel', y - p.reach, spd, dunk); const a = an.hopLift(name, 'rel', 1, spd, dunk), b = Math.max(0.05, an.hopLift(name, 'rel', 2, spd, dunk) - a); return 1 + (y - o.y * p.A.k - a) / b; }
function dunkGo(p, clip, o, style, P, form) {
  const A0 = p.A.an, s = S.attack[p.team], rim = RIMV(s), hs = P && P.hs || dunkHs(p, clip, o.rate), U = glOf(clip); p.shotKind = 'dunk'; p.released = false; p.sh = null;
  const hand = !!U.left !== !!o.mir ? 0 : 1, two = !!U.two, A = act(p, 'dunk', clip, { ...o, dunk: true, key: 'rel', gain: 1.6, hs, on: k => { if (k === 'land') p.landT = 0.25; }, end: () => { p.dunk = null; p.A.an.pin = null; p.A.fix = null; p.A.rim = null; } }); A.maxWarp = 2.6; A.leap = 1.2; if (P.tk) { A.fast = { to: A.ev.off, r: P.fast }; A.steer = 4; }
  if(form==='spin') A.dunkSpin=o.mir?-1:1;
  p.dunk = { style, form, rev:style==='reverse', hand, two, t: 0, slam: false, dir: V3(-P.ux, 0, -P.uz), rim };
  // 球跟著真人的手，快到籃框時修正到籃框正上方，再往下扣進去
  if(form && p.A.body.c.build?.parts) gatherDunk(p.A,p.dunk);
  dunkFix(p, rim);
  notifyShot(p); cineQueue(p);
}
function dunkFix(p, rim) {
  // 自己收球和接到空接球後，都從同一組手腕、手指和籃框約束開始。
  const { two, hand } = p.dunk;
  p.dunk.grip = !!p.A.body.c.build?.parts;
  p.A.rim = { two, hand, x: rim.x, y: RIM_H, z: 0, R: RIM_MID, w: 1 };
  const e = p.A.an.act.ev;   // 揮臂越來越快，到籃框上方不停留，直接砸進去；往上帶的時候球在籃框外側，不會從網子裡面穿過去
  const W=two?7.1:6.8, release=two?.98:.94;
  if(p.dunk.load)p.A.an.act.strikeFrame=e.rel-W*(1-release);
  p.A.fix = (q, dt) => { if (p.released) return; const f = p.A.an.f, u = p.A.fixU = clamp((f - (e.rel - W)) / W, 0, 1), go = u * u * (1.6 - 0.6 * u), up = smooth(0, 0.62, u), d0 = p.dunk ? p.dunk.dir : V3(), R = p.dunk?.two ? .455 : .405;
    // A standing power finish starts below the net. Bring it to the
    // outside shoulder during the rise, before the hands meet the net.
    const standing=p.dunk?.form==='power',lowCarry=standing ? 1.58 : .72;
    const out = () => { const x = q[0] - rim.x, z = q[2] - rim.z; if ((!standing && q[1] > RIM_H + 0.145) || q[1] < RIM_H - lowCarry || hyp(x, z) >= R) return; const a = x * d0.x + z * d0.z, b = clamp(-x * d0.z + z * d0.x, -R * 0.9, R * 0.9), w = smooth(RIM_H - lowCarry, RIM_H - 0.5, q[1]) * (1 - (standing ? smooth(.365,.64,u) : smooth(RIM_H + 0.10, RIM_H + 0.145, q[1]))), A = lerp(a, Math.max(a, Math.sqrt(R * R - b * b)), w); q[0] = rim.x + d0.x * A - d0.z * b; q[2] = rim.z + d0.z * A + d0.x * b; };
    // 球越過籃圈後，手腕向下壓，球離手繼續向下，手順勢去抓框。
    const uu = (f - (e.rel - W)) / W, dk = p.dunk; if (dk && dt > 0) { const P = p.A.body.P, o = dk.pp; if (o) dk.pv = [(P[0] - o[0]) / dt, (P[1] - o[1]) / dt, (P[2] - o[2]) / dt]; dk.pp = [P[0], P[1], P[2]]; } if (dk && !dk.guiding && uu > 0.5 && dk.mk == null) dk.mk = p.forceMake ?? true;   // 灌得到就進（沒有人的手碰到球就不會彈出來，見 07 的 dunkStop）；指定不進的（灌籃大賽）在往下砸之前就要知道
    const two = dk && dk.two, top = dk?.load ? (two?.21:.233) : two ? .214 : .30;
    const low = dk && dk.mk === false ? .155 : dk?.load ? .105 : two ? .14 : .165;
    const sl = clamp((uu - .5) / (release - .5), 0, 1);
    const h = uu <= .5 ? .17 + (top - .17)*Math.sin(Math.PI*u) : top - (top - low)*Math.pow(sl, 3.2);
    // Carry past the near edge before the wrist rolls over. A forward
    // elbow on the one-handed swing needs space for the forearm here.
    const diagonal=two ? smooth(.28,.65,Math.abs(dk.gripTurn||0)) : 0;
    // Leave a little room outside the tube through the last push
    // with two hands. Otherwise the two possible forearm corrections
    // alternate as the wrist comes directly above the contact normal.
    const clearance=.031*diagonal*smooth(.54,.72,u)*(1-smooth(.85,.98,u))
      + (standing?.062*smooth(.53,.77,u)*(1-smooth(.83,.98,u)):0);
    const centre = clearance + .03 + .035 * smooth(.5, 1.1, uu)
      + (two ? .065*smooth(.35,.61,u)*(1-smooth(.76,.97,u)) : .060*smooth(.54,.74,u)*(1-.36*smooth(.87,.98,u)));
    // A short attempt descends onto the near tube. Let the normal
    // hoop collision generate the carom, instead of flipping the ball
    // upward in midair when the palm opens.
    const off=dk?.load && dk.mk===false ? lerp(centre,RIM_R+.0144,smooth(.5,.92,u)) : centre;
    // Start the gather before the jump apex on clips with a low pocket.
    // Give the elbows room to come forward before extending the wrists.
    if(dk?.load)loadDunk(p.A,dk,q);
    if (!dk?.load && two && uu<.55) {
      const P=p.A.body.P;
      const shoulder=(P[22]+P[34])*.5;
      const lead=smooth(-.80,.12,uu)*(1-smooth(.14,.55,uu));
      q[1]+=lead*Math.max(0,shoulder+.39*p.A.k-q[1]);
    }
    // On a standing gather the ball is already in the net's
    // vertical range when u reaches zero. Apply the radius once.
    // At 240 Hz the old 4.5 cm height window pulled the ball across
    // the ring in three frames. On a standing jump roll both wrists
    // forward over the entire apex, after the ball clears the tube.
    if (u < .64 && !standing) out();
    // An early tomahawk can leave the shoulder a full metre back
    // during extension. Keep circling with the shoulder until the
    // elbow has room to unroll past the leading edge of the ring.
    // On a long take-off the shoulders are still behind the ball
    // as it goes over the lip. The tall wind-up travels further than
    // a direct reach. Two palms roll forward from a shorter arc.
    const carry=dk?.form==='sideTom' || dk?.form==='tom' ? .277 :
      dk?.form==='reach' ? .199 : dk?.form==='twoTom' ? .069 :
      // The outside shoulder is still rounding the turn on a 360.
      // Finish the arc in the hand before driving toward the centre.
      dk?.form==='spin' ? .174 : dk?.form==='windmill' ? .157 : 0;
    const pull = smooth(.41, .89, u), aim = lerp(go, 1, pull)
      - carry*smooth(.39,.65,u)*(1-smooth(.65,.89,u));
    // Keep the centre of the ball and the two grip points on the same
    // approach radius when the shoulders turn across the lane.
    const turn=two ? (dk.gripTurn||0) : 0, co=Math.cos(turn), si=Math.sin(turn);
    const sideX=co*d0.x-si*d0.z,sideZ=si*d0.x+co*d0.z;
    q[0] = lerp(q[0], rim.x + sideX * off, aim); q[2] = lerp(q[2], sideZ * off, aim); q[1] = lerp(q[1], RIM_H + 0.17, up) + h - 0.17;
    // A short wing can reach the apex before the shoulder has travelled
    // over the lip. Keep the carry outside for that part of the swing.
    // Preserve the strike point, elbow reserve and actual bone lengths.
    if(dk?.load && u>.39 && u<.925 &&
       (dk.form==='reach' || dk.form==='power' || dk.form==='windmill' ||
        dk.form==='spin' || dk.form==='clutch')){
      // Keep a two-hand gather inside the reach of *both* shoulders.
      // The outside elbow of a turning dunk gets there a little later.
      const a=p.A,P=a.body.P;
      const reach=a.aA+a.aB+(two?.289:dk.form==='clutch'?.284:.304)*a.k;
      let give=0;
      for(let h=0;h<2;h++){
        if(!two && h!==dk.hand)continue;
        const i=h?33:21,x=q[0]-P[i],y=q[1]-P[i+1],z=q[2]-P[i+2];
        const far=x*x+y*y+z*z-reach*reach;
        const along=-(x*sideX+z*sideZ);
        if(far>0 && along>.18)give=Math.max(give,Math.min(dk.form==='clutch'?.126:.078,far/(2*along)));
      }
      give*=smooth(.39,.595,u)*(1-smooth(.77,.925,u));
      q[0]+=give*sideX;q[2]+=give*sideZ;
    }
    if (sl >= 1-1e-7 && ball.holder === p) p.pathRel = true;
    if (u < .64 && (u > 0 || standing)) out();
  };
}
// ================= 傳球 =================
// A runner can still be over the line after a baseline throw-in. The
// lead calculation for the ball is in bounds, but his shoes may not be.
function passOption(q){
  if(!q || !q.onCourt || !q.A || q.hidden || downed(q))return false;
  const x=q.pos.x,z=q.pos.z,mx=HX-Math.abs(x),mz=HZ-Math.abs(z);
  if(mx>3.9 && mz>3.9)return true;
  if(mx<=0 || mz<=0)return false;
  const vx=Math.max(0,Math.sign(x)*q.vel.x),vz=Math.max(0,Math.sign(z)*q.vel.z);
  if(mx<.13+.10*vx+vx*vx/15 || mz<.13+.10*vz+vz*vz/15)return false;
  if(mx>.8 && mz>.8)return true;
  return groundedOutside(q)<0;
}
// A raised shoe can cross the plane of the sideline. A player on the
// floor steps out when a supporting heel or toe actually touches it.
function groundedOutside(q){
  const P=q.A.body.P;
  for(const bone of inboundFeet){
    const j=3*bone,heel=bone===BN.LFoot || bone===BN.RFoot;
    if(P[j+1]<(heel ? .118 : .070)*q.scale && (Math.abs(P[j])>=HX || Math.abs(P[j+2])>=HZ))return j;
  }
  return -1;
}
function passTarget(p,dir){
  let best=null,cost=Infinity;
  const s=S.attack[p.team],front=S.phase==='live' && S.poss===p.team && S.fc;
  for(const t of teams[p.team]){
    if(t===p || !passOption(t))continue;
    // Never redirect a button pass to a backcourt violation just
    // because an intended corner receiver stepped out of bounds.
    if(front && t.pos.x*s+Math.min(0,t.vel.x*s)*.3<=.18)continue;
    const dx=t.pos.x-p.pos.x,dz=t.pos.z-p.pos.z,d=hyp(dx,dz);
    const angle=dir?Math.acos(clamp((dx*dir.x+dz*dir.z)/((d*hyp(dir.x,dir.z))||1),-1,1)):0;
    const score=d*.05+angle*2.2;
    if(score<cost){cost=score;best=t}
  }
  return best;
}
import {PassStroke,passHand,catchPoint,bouncePlant,inboundArc,runPocket} from './pass-motion.js';
import {readLane,passStyle,bounceFlight} from './passing.js';

// A deliberate lob call can start a cut. The AI still evaluates screens,
// defender proximity and its willingness to take the risk in lobOK().
function lobTarget(p,dir){
  if(!p || !p.A || p.action || S.phase!=='live' || ball.holder!==p)return null;
  const dist=distB(p);
  if(dist<2.4 || dist>12.6)return null;
  let best=null,score=-Infinity;
  for(const q of teams[p.team]){
    if(q===p || !q.canDunk || q.sta<.22 || !canAct(q) || !passOption(q))continue;
    const d=distB(q),dx=q.pos.x-p.pos.x,dz=q.pos.z-p.pos.z,gap=hyp(dx,dz);
    if(d<.65 || d>5.5 || gap<1.65 || gap>12.6 || d>dist+1.1)continue;
    const approach=((basketX(q.team)-q.pos.x)*q.vel.x-q.pos.z*q.vel.z)/d;
    if(approach< -1.65 || d>4.6 && approach<.35)continue;
    const aim=dir?(dx*dir.x+dz*dir.z)/gap:0;
    const value=1.25*aim+.26*approach+.38*Math.min(2,nearestOpp(q)[1])
      -Math.abs(d-2.6)*.32+(q.cutting>0?.4:0);
    if(value>score && lobCan(q)){best=q;score=value}
  }
  return best;
}
function requestPass(p,dir,onlyLob=false,buffered=false){
  const target=(onlyLob || buffered || inp.sprintHeld || inp.b3) && lobTarget(p,dir);
  if(target)return doPass(p,target,12.5,true);
  if(!onlyLob)doPass(p,passTarget(p,dir));
}
function behindDelivery(p,side,release,backCut){
  // Local +X points to the left. Send left with the right hand and
  // right with the left, irrespective of team, camera, or handedness.
  const a=p.A,mirror=side<0,hand=mirror?0:1;
  const motion=act(p,'pass','pick2back_7',{from:52,mir:mirror,rate:1.08,keepBall:true,
    on:key=>{if(key==='deliver')motion.deliver=release}});
  motion.rearHand=hand;
  motion.ev.deliver=motion.c.s+64;
  motion.to=motion.c.s+72;
  if(backCut){
    // A trailer can cut forward during the gather. Pivot over the
    // loading hip to leave a clear lane behind the pelvis on release.
    const start=p.facing,to=p.passTo;
    motion.key=motion.ev.deliver;
    motion.az=()=>{
      const lead=.33+Math.max(0,(motion.key-a.an.f)/32.4);
      const aim=dirTo(p,to.pos.x+lead*to.vel.x,to.pos.z+lead*to.vel.z);
      return start+side*clamp(side*wrap(aim-start)-2.10,-1.12,-.08);
    };
    motion.tgt={yaw:motion.az()};
  }
  const from=[a.bl.x,a.bl.y,a.bl.z],hip=a.body.P.slice(0,3);
  const support={l:hand?0:1,r:hand?1:0,up:0,dir:[0,.34,0]};
  a.bl.m='path';a.bl.src='p';a.bl.ox=a.bl.oy=a.bl.oz=0;
  a.path=(dt,out)=>{
    const u=clamp((a.an.f-motion.c.s-52)/12,0,1),y=a.an.root.yaw;
    const P=a.body.P,k=a.body.c.H/1.9,cs=Math.cos(y),sn=Math.sin(y);
    const th=u*Math.PI*.98;
    const x=-side*(.31+.20*Math.sin(th))*(1-.72*smooth(.6,1,u))*k;
    const z=(.34*Math.cos(th)-.02)*k;
    const blend=smooth(0,.46,u);
    // Carry the starting pocket along with the pelvis in stride. A
    // world-fixed gather leaves the ball behind a running ballhandler.
    out[0]=lerp(from[0]+P[0]-hip[0],P[0]+cs*x+sn*z,blend);
    out[1]=lerp(from[1],P[1]+(.13-.18*Math.sin(th))*k,blend);
    out[2]=lerp(from[2]+P[2]-hip[2],P[2]-sn*x+cs*z,blend);
    const dir=support.dir;
    // Roll onto the trailing pads before the ball leaves the hip.
    // Otherwise an extending fingertip can block its own pass.
    const turn=smooth(.42,.89,u),to=p.passTo;
    if(turn>0 && to){
      const x=to.pos.x+.26*to.vel.x-out[0],z=to.pos.z+.26*to.vel.z-out[2];
      const scale=.13/(hyp(x,z)||1);
      const palm=motion.trail??=[0,0,0];
      palm[0]=-x*scale;palm[1]=.012;palm[2]=-z*scale;
      motion.cup=turn;
    }
    dir[0]=-side*cs;dir[2]=side*sn;
    // The palm trails the ball around the hip. Keep its arc within
    // the current shoulder's reach while the upper body recoils.
    const w=smooth(.28,.68,u),s=hand?33:21;
    dir[1]=.34-.20*w;
    dir[0]+=sn*.35*w;dir[2]+=cs*.35*w;
    const dx=out[0]+dir[0]*BALL_R-P[s],dz=out[2]+dir[2]*BALL_R-P[s+2];
    const reach=a.aA+a.aB+.046*k;
    const floor=P[s+1]-dir[1]*BALL_R-Math.sqrt(Math.max(.045,reach*reach-dx*dx-dz*dz));
    out[1]+=w*Math.max(0,floor-out[1]);
    return support;
  };
}
// Clip, entry frame, release offset in degrees, playback rate.
// The three fake and dead-ball clips have their own original release timings.
const shortDeliveries=[['ps1',.5,-4,.95],['ps2',7.5,10,1.05],['ps3',7.5,-13,1.05]];
const delivery={
  passC:shortDeliveries[1],passB:['ps3',6,-13,1.04],passH:shortDeliveries[0],
  passO:['gps1',14,18,1.38],high:['gps1',11,18,1.35],outlet:['gps3',13,22,1.25],
  lobGather:['gps1',15,18,1.35],
  hook:['gps3',10,24,1.14],shovel:['gps3',16,17,1.25],pocket:['gps3',15,19,1.34],
  skip:['gps1',12,18,1.35],touch:['ps2',10,10,1.24],
  wrap:['gps3',14,22,1.32],lead:['gps3',15,22,1.42],lookaway:['gps3',14,22,1.36],oop:['ps1',.5,-4,1.04]
};
function doPass(p,to,speed=12.5,called=false){
  if(!to || to===p || to.team!==p.team || ball.holder!==p || p.action || !p.A)return;
  if((S.phase==='live' || S.phase==='inbound') && !passOption(to))return;
  // 已經過半場：電腦不把球傳給還在後場、或正往後場退的隊友（回場違例）。搶到進攻籃板就往後長傳時最常發生
  // 自己快跨過中線時也一樣：起手到放手之間人已經過線，球就變成往後場傳
  if(S.phase==='live' && !called && !isUser(p) && (to.pos.x+to.vel.x*.45)*S.attack[p.team]<.5 &&
     (S.fc || (p.pos.x+p.vel.x*.55)*S.attack[p.team]>-.4))return;
  if(p.A.bl.fly){const q=isUser(p)&&!globalThis.OLDKEYS;if(q)p.A.bl.rush=2.1;p.queue={fn:()=>doPass(p,to,speed,called),t:q?.14:.4};return}   // 玩家按了傳球：球加快彈回來，不空等
  if(isUser(p) && S.phase==='live'){scNote(p,'act','p',.95);scNote(p,'to',to.num,.94)}
  to.gotFrom=p;
  if(S.phase==='live')S.passN=(S.passN||0)+1;
  const lane=readLane(p,to,opp(p)),side=Math.sign(lane.turn)||1;
  const live=S.phase==='live',inbound=S.phase==='inbound';
  const want=live && (called && lobCan(to) || p.wantLob && lobOK(p,to));
  const recentBehind=S.gameT<S.behindUntil[p.team];
  let kind=want?'oop':passStyle(lane,p.post,handOff(p,to),live?p:null,recentBehind);
  if(live && !want && !p.post && !globalThis.OLDCUT)kind=saferPass(p,to,kind,lane);
  if(globalThis.CAL && live)calPass(p,to);
  p.preShot=null;
  p.passTo=to;p.passSpd=speed;p.passKind=kind;p.wantLob=false;
  p.laneCut=live && !want && !globalThis.OLDCUT ? spotPass(p,to,kind) : null;   // 傳球的起手動作：站在路線旁的人看得出來，先往球路移
  // Once the passer commits, ease out of the call for the ball. A
  // cutter signalling for a lob must still receive a chest pass low.
  const call=to.A?.an?.ov;
  if(call && (call.c.n===SIGNAL.lob || call.c.n===SIGNAL.want ||
              call.c.n===SIGNAL.call))call.out=true;
  if(want && live)p.lobPl=lobPlan(to);
  p.lobCv=want && live ? lobPick(to,p.lobPl.o.T,Math.max(.82,Math.min(LOBMAX,p.lobPl.need))+.25) : null;   // 傳高球的起手動作看得出來：守方在球離手之前就開始往接球點跑
  p.bounceLane=live && kind==='passB' ? lane.bounceLane : null;
  const a=p.A;
  let pickup=p.drib ? a.bl.h : -1;
  if(live && kind!=='passH' && kind!=='behind' && !p.drib && a.heldCatch){
    // On a catch and swing start from the hand still supporting the
    // ball. Do not skip across the chest to the outside throwing hand.
    const v=a._cp||=[];
    pickup=+(a.handContact(1,v)<a.handContact(0,v));
  }
  if(kind!=='passH' && (live || inbound)){
    // The displayed start already contains the previous torso offset.
    a.bo.fill(0);
    a.bsh?.fill(0);
  }
  if(p.drib)pickUp(p);
  p.post=null;
  const deliver=()=>{
    if(ball.holder!==p || p.passTo!==to)return;
    throwPass(p);
    if(live && (kind==='behind' || kind==='passH')){
      const a=p.A;
      a.passFinish={kind,hand:kind==='behind'?a.an.act?.rearHand:-1,age:0,clip:a.an.ov||a.an.act};
    }
  };
  if(kind==='behind')return behindDelivery(p,side,deliver,lane.backCut);
  const directed=inbound || live && kind!=='passH';
  const hand=live && directed ? passHand(lane,p,kind) : -1;
  // Start a wing push with the one-arm delivery, otherwise the original
  // two-hand clip continues pushing the guide hand after it lets go.
  const singlePush=hand>=0 && (kind==='passC' || kind==='passB');
  // A lob after a bounce starts down at the hip. Use the high
  // gather so the guide hand can join before the release overhead.
  const lob=kind==='oop' && canTakeLob(to) ? lobPlan(to).o.at : null;
  const style=singlePush ? (kind==='passB'?'pocket':'lead') :
    kind==='oop' && pickup>=0 ? (lob?'lobGather':'high') : kind;
  const [clip,entry,az,prt]=delivery[style];
  // When the user taps early, the inbounder may still be facing the
  // stands. Use the preparation step and turn before raising the ball.
  const wheel=Math.abs(lane.turn)>1.12 && (inbound || directed && hand<0);
  const windup=wheel ? Math.ceil((Math.abs(lane.turn)-1.12)*5) : 0;
  const gather=pickup>=0 && directed && !a.heldCatch;
  const extra=gather ? (hand!==pickup?5:3) : 0;
  const from=Math.max(0,entry-Math.max(windup,extra));
  const mir=hand>=0 ? hand===0 : wheel ? az*lane.turn<0 : clip==='gps3' ? side>0 : !!p.lefty;
  const trim=az*D2R*(mir?-1:1);
  let stroke;
  // Lead the lob to the airborne catch. Steering the shoulders towards
  // a cutter's feet could send the pass out sideways on a baseline cut.
  const yaw=()=>stroke ? stroke.aim() : lob ? dirTo(p,lob.x,lob.z)-trim :
    dirTo(p,to.pos.x+to.vel.x*.3,to.pos.z+to.vel.z*.3)-trim;
  if(kind==='lookaway'){
    const fake=p.facing-side*.38;
    p.passDecoy=V3(p.pos.x+Math.sin(fake)*5,1.55,p.pos.z+Math.cos(fake)*5);
  }
  const turn=Math.abs(wrap(yaw()-p.facing));
  // The animation event is evaluated before the skeleton. Let the release
  // frame finish its hand solve before sampling the ball for flight.
  const on=key=>{
    if(key!=='rel')return;
    if(stroke)stroke.pending=true;
    else deliver();
  };
  let motion;
  // The planted gps3 clip steps through a quarter turn. Mirroring
  // its feet from the throwing hand would turn away from the wing
  // and can send the root around the long side of the angle seam.
  const plant=directed && clip==='gps3' && Math.abs(lane.turn)>.55;
  const plantSide=plant ? lane.turn<0 : mir;
  // A jog leaves time to plant and open the hips to a wide pass.
  // Keep the running stride for a sprint or a short forward push.
  const stepToWing=plant && Math.abs(lane.turn)>1.10 && speedOf(p)<2.75;
  if(inbound || stepToWing || speedOf(p)<1.5 && (turn<2 || plant) || directed && Math.abs(lane.turn)>1.76){
    const tgt={yaw:yaw()};
    if(inbound && S.ib){
      const {stance,inward}=S.ib;
      // Stay over the planted feet, without drifting toward the cutter.
      const step=Math.min(0,(stance.x-p.pos.x)*inward.x+(stance.z-p.pos.z)*inward.z);
      tgt.x=p.pos.x+step*inward.x;
      tgt.z=p.pos.z+step*inward.z;
    }
    // Keep a planted lob in the same gather window as the moving
    // delivery. The dribbler still has to load the second hand.
    const rate=style==='lobGather' ? prt : Math.min(1.15,prt);
    motion=act(p,'pass',clip,{from,mir:plantSide,swapArms:plantSide!==mir,key:'rel',tgt,gain:2.2,rate,on});
    motion.az=plant ? ()=>{stroke.aim();return stroke.hips()} : yaw;
    if(plant){motion.wingStep=true;motion.turn=lane.turn}
    if(inbound){
      motion.inboundGrip=new Float32Array(6);
      for(let h=0;h<2;h++)p.A.palm(h,motion.inboundGrip,3*h);
    }
    if(wheel)motion.wheel=true;
    motion.to=motion.ev.rel+9;
  }else{
    p.action='pass';p.actT=0;p.passYaw=yaw;
    motion=p.A.an.overlay(clip,{from,mir,rate:prt,inT:.17,outT:.24,to:evFrame(clip,'rel')+8,on,
      end:()=>{if(p.action==='pass')p.action=null;if(p.passYaw===yaw)p.passYaw=null}});
    motion.yaw=yaw();p.A.bl.m='ov';
  }
  if(directed){
    motion.pickup=pickup;
    if(lob)motion.lobPoint=lob;
    stroke=motion.stroke=new PassStroke(p,to,kind,hand,motion,from,trim);
    const a=p.A,b=a.bl;
    if(live && kind==='passB' && !stroke.one && !stroke.pads){
      // Six palm coordinates followed by both upper-arm and
      // forearm rotations. A dribble pickup has its own palm trace.
      stroke.pushGrip=new Float32Array(22);
      for(let h=0;h<2;h++)a.palm(h,stroke.pushGrip,h*3);
    }
    b.m='path';b.src='p';b.ox=b.oy=b.oz=0;
    a.path=(dt,q)=>stroke.carry(dt,q);
  }
}
function sendStroke(p,stroke){
  stroke.pending=false;
  if(ball.holder!==p || p.action!=='pass' || p.passTo!==stroke.to)return;
  stroke.sent=true;stroke.age=0;
  throwPass(p);
  const v=ball.vel;
  stroke.angle=Math.atan2(v.x,v.z);
  stroke.release(p.A,v);
  p.A.path=null;
}
function canTakeLob(to){
  return S.phase==='live' && to.canDunk && canAct(to) && distB(to)<6.4;
}
function throwPass(p) {
  const to = p.passTo, speed = p.passSpd, kind = p.passKind; p.passTo = null; p.wantLob = false;
  const quickShot=p.preShot;
  p.preShot=null;
  if(kind==='behind')S.behindUntil[p.team]=S.gameT+12;
  if(kind==='oop' && canTakeLob(to))
    return lobPass(p,to);
  if(kind==='passH'){
    const b=p.A.bl,from=V3(b.x,b.y,b.z),c=chest(to);
    // Give the ball on the inside hip as the cutter plants near a
    // boundary, rather than leading them over the baseline.
    const tgt=V3(clamp(c.x+to.vel.x*.16,-HX+.54,HX-.54),1.08*to.scale,
                 clamp(c.z+to.vel.z*.16,-HZ+.54,HZ-.54));
    const T=clamp(from.distanceTo(tgt)/4.2,.12,.3),v=tgt.clone().sub(from).divideScalar(T);
    v.y+=.5*G*T;
    releaseBall(p,'pass');ball.pos.copy(from);ball.vel.copy(v);
    ball.pass={from:p,to,t:0,T,tried:new Set(),kind,tgt,quickShot,hand:true,prep:p.actT};
    sfx.pass(from,v,camera);
    p.noGrabT=.35;return;
  }
  // 趴在地上傳：球從手上（地板高度）出去，不會突然跳到胸口的高度
  const b=p.A.bl,from=V3(b.x,b.y,b.z);
  const bounce=kind==='passB'||kind==='pocket',tgt=V3();
  let T=catchPoint(tgt,p,to,kind,from);
  const catchY=tgt.y;
  if(S.phase==='inbound' && kind==='passO')T=inboundArc(from,tgt,T,opp(p));
  const lane=p.bounceLane;
  p.bounceLane=null;
  const v=tgt.clone().sub(from).divideScalar(T);v.y+=.5*G*T;
  if(bounce){
    const flight=bounceFlight(from.y,catchY,BALL_R,G,T);
    v.set((tgt.x-from.x)*flight.horizontal,flight.vy,(tgt.z-from.z)*flight.horizontal);
  }
  releaseBall(p,'pass');ball.pos.copy(from);ball.vel.copy(v);
  ball.pass={from:p,to,t:0,T,tried:new Set(),kind,bounce,quickShot,tgt:tgt.clone(),prep:p.actT};
  if(!globalThis.OLDCUT)planCut(ball.pass);
  // Plant behind the pocket. Chasing the ball's endpoint with the feet
  // puts the receiver's chest between the hands and the incoming ball.
  const groundSpeed=hyp(v.x,v.z)||1;
  const closing=-(to.vel.x*v.x+to.vel.z*v.z)/groundSpeed;
  const facing=-(Math.sin(to.facing)*v.x+Math.cos(to.facing)*v.z)/groundSpeed;
  if(S.phase==='inbound' || kind==='outlet' || T<.36 && (kind==='passC'||kind==='lookaway') &&
     (closing>.65 || closing>-.5 && facing>.62)){
    // A cutter coming back towards a short pass will keep closing
    // even while braking. Give the hands room before reaching the
    // ball. A corner player still has to plant inside both lines.
    const step=(kind==='outlet'?.41:.36)/groundSpeed;
    ball.pass.feet={x:clamp(tgt.x+v.x*step,.61-HX,HX-.61),
                    z:clamp(tgt.z+v.z*step,.61-HZ,HZ-.61)};
  }else if(lane && kind==='passB'){
    ball.pass.outside=true;
    ball.pass.feet=bouncePlant(lane,to,tgt,v,T);
  }
  sfx.pass(from,v,camera);
  if (S.phase === 'live' && S.fc && isUser(p)) p.gg = S.gameT;   // 玩家傳完球，操作權會跳到接球的人身上；留下來的這個人接著要做什麼，看 10i_mates.js
  if (S.phase === 'live' && S.fc && !isUser(p)) { if (p.role <= 2 && distB(p) > 5 && Math.random() < 0.3 &&
      !S.screen[p.team] && !S.off?.[p.team] && !teams[p.team].some(q=>q!==p && (q.cutting>0 || q.oop))) { p.cutting = 1.5; p.cutSide = clamp(-p.pos.z * 0.2, -1, 1); } else { p.relocT = 3; p.reloc = [rand(-1.5, 1.0), (to.pos.z > p.pos.z ? -1 : 1) * rand(1.0, 2.2)]; } } p.noGrabT = 0.35;
}
const oopHs = (p, n, rt) => clamp(Math.max(p.A.an.hopFor(n, 'top', RIM_H + 0.18 - p.reach, rt), dunkHop(p, n, rt)), 0.85, 2.3);
// 高球要傳到哪：依接球人自己的空中接力動作，算出「接到球那一格」手在哪裡
function oopPlan(to, running=false) {
  const s = S.attack[to.team], rim = RIMV(s), dir = V3(to.pos.x + to.vel.x * 0.35 - rim.x, 0, to.pos.z + to.vel.z * 0.35); if (dir.x * s > -0.25) dir.x = -s * 0.25; dir.normalize();
  // Twelve players have a dedicated catch. Retarget the same two-phase
  // takeoff and catch for the others, retaining their reach, lift and stride.
  // The generic rebound clip has no ball curves to synchronize against.
  const n = (!running && sig(to, 'dO')) || (db.by.dO7 ? 'dO7' : null), ux = -dir.x, uz = -dir.z, k = to.scale;
  if (!n) return { dir, T: V3(rim.x + dir.x * 0.62, 0, dir.z * 0.62), at: V3(rim.x + dir.x * 0.5, RIM_H + 0.32, dir.z * 0.5) };
  const c = db.by[n], U = glParam(n), mir = !!to.lefty && !U.two, sg = mir ? -1 : 1, t0 = Math.round(c.s + c.i.top), t1 = Math.round(c.s + c.i.rel), D = db.rootDelta(t0, t1, false, {}), a = db.palmAt(t0, false, 0, new Float32Array(3)), b = db.palmAt(t0, false, 1, new Float32Array(3)), al = (a[2] + b[2]) / 2 * k, hs = oopHs(to, n, c.j.rt), an = to.A.an, tr = clamp((an.airSec(c.i, c.i.rel, hs, c.j.rt) - an.airSec(c.i, c.i.top, hs, c.j.rt)) * 2.3, hyp(D.x, D.z) * k, 0.8);   // 接到球之後還會往籃框飄多遠：接球點往外移，扣的那一刻人剛好在籃框前面
  const T = V3(rim.x + ux * U.along * k - uz * sg * U.right * k, 0, uz * U.along * k + ux * sg * U.right * k), R = T.clone(); T.x -= ux * tr; T.z -= uz * tr; return { dir, n, U, mir, two: !!U.two, hand: !!U.left !== mir ? 0 : 1, T, R, yaw: Math.atan2(ux, uz) + U.yaw * D2R * sg, at: V3(T.x + ux * al, RIM_H + 0.09, T.z + uz * al) };
}
// 接高球的人要先用跑的到起跳點，再照動作本身的步伐起跳：算出起跳點在哪、從動作的第幾格開始、總共要多久。
// 不能靠把人硬拉過去（以前站在四公尺外也會滑到籃下、在空中飛五公尺）。來不及的就不能傳高球（LOBMAX）
const LOBMAX = 1.46;
function lobPlan(to) {
  // A practice reset and a new possession can have the same clock
  // value. A takeoff mark on the old end is not a reachable lob.
  const s=S.attack[to.team];
  if(to.lpT===S.gameT && to.lpP && to.lpSide===s &&
     to.lpX===to.pos.x && to.lpZ===to.pos.z)return to.lpP;
  to.lpSide=s;to.lpX=to.pos.x;to.lpZ=to.pos.z;
  to.lpT=S.gameT;
  const o=oopPlan(to);
  if(!o.n)return to.lpP={o,x:o.T.x,z:o.T.z,f:0,need:eta(to,o.T.x,o.T.z,.5)+.5};
  let best=lobEntry(to,o);
  // A big already on the block can jump off a standstill. On a cut
  // from the wing allow the running plant if it actually saves time.
  if(o.n!=='dO7' && db.by.dO7 && hyp(to.pos.x-o.T.x,to.pos.z-o.T.z)>1.15 &&
     hyp(best.x-o.T.x,best.z-o.T.z)<1.12){
    const stride=lobEntry(to,oopPlan(to,true));
    if(stride.need+.05<best.need)best=stride;
  }
  return to.lpP=best;
}
function lobEntry(to,o){
  const c = db.by[o.n], j = c.j, k = to.A.k, air = to.A.an.airSec(c.i, c.i.top, oopHs(to, o.n, j.rt), j.rt); let best = null;
  for (let u = 0; u <= 2; u++) {
    const f = Math.round(lerp(j.fr[0], j.fr[1], u / 2)), D = db.rootDelta(Math.round(c.s + f), Math.round(c.s + c.i.top), o.mir, {}), y = o.yaw - (D.yaw || 0), cs = Math.cos(y), sn = Math.sin(y), x = o.T.x - (cs * D.x + sn * D.z) * k, z = o.T.z - (-sn * D.x + cs * D.z) * k, need = eta(to, x, z, 0.4) + (c.i.off - f) / 30 / j.rt + air + 0.03;
    if (!best || need < best.need) best = { o, x, z, f, need };
  }
  return best;
}
const lobCan = to => lobPlan(to).need < LOBMAX + 0.25;   // 起手到放手大約還有四分之一秒可以先跑
function lobPass(p, to) {
  const P = lobPlan(to), o = P.o, b = p.A.bl, from = V3(b.x, b.y, b.z), tgt = o.at, T = clamp(Math.max(from.distanceTo(tgt) / 9, P.need), 0.82, LOBMAX), v = tgt.clone().sub(from).divideScalar(T); v.y += 0.5 * G * T;
  releaseBall(p, 'pass'); ball.pos.copy(from); ball.vel.copy(v); ball.pass = { from: p, to, t: 0, T, tried: new Set(), kind:'oop', lob: true, tgt: tgt.clone() }; to.oop = { t: 0, T, spot: V3(P.x, 0, P.z), f0: P.f, dir: o.dir, o }; p.noGrabT = 0.4;
  lobGuard(ball.pass, o.T); { const dx = basketX(to.team) - to.pos.x, dz = -to.pos.z, l = hyp(dx, dz) || 1; ball.pass.slow = (to.vel.x * dx + to.vel.z * dz) / l < 1.5 && l > 1.4; }
  if (isUser(p) && S.phase === 'live') scNote(p, 'act', 'l', 0.95);
  sfx.pass(from,v,camera);
}
// 高球要飛 0.8 秒以上，守方看得到：最來得及的那個人衝到接球點旁邊（自己來的那一側，不跟接球的人搶同一格），跳起來把球撥掉。
// 手真的碰到球才算；來不及、或被甩在後面太遠就沒有人去
const lobGuard = (ps, at) => { ps.cov = lobPick(ps.to, at, ps.T); };
function lobPick(to, at, T) {
  let best = null, bm = -0.4;
  for (const q of opp(to)) {
    if (isUser(q) || !canAct(q) || downed(q) || airborne(q)) continue; const dx = q.pos.x - at.x, dz = q.pos.z - at.z, l = hyp(dx, dz) || 1, r = Math.min(l, 0.62), x = at.x + dx / l * r, z = at.z + dz / l * r;
    const m = T - 0.36 - eta(q, x, z, 0.25) + (guardOf(to) === q ? 0.08 : 0) + (q.role >= 3 ? 0.08 : 0) - (q.team === 1 ? (D().react - 1) * 0.3 : 0); if (m > bm) { bm = m; best = { q, x, z, m }; }
  }
  return best;
}
import {tipLob} from './receive.js';
function lobDefend(ps, left) {
  const C = ps.cov; if (!C) return false; const q = C.q, dx = ps.tgt.x - q.pos.x, dz = ps.tgt.z - q.pos.z, d = hyp(dx, dz);
  if (!C.j) {
    const v = q.num % 3, clip = ['gb4', 'gb5', 'gb3'][v], from = [6, 4, 5][v], lead = (db.by[clip].i.apex - from) / 30 / 1.14; if (left > lead + 0.02) return false; C.j = 1;
    if (d > 1.15 || !canAct(q) || airborne(q)) { ps.cov = null; return false; } const yaw = Math.atan2(dx, dz), go = clamp(d - 0.42, 0, 0.35), side = (ball.pos.x - q.pos.x) * Math.cos(yaw) - (ball.pos.z - q.pos.z) * Math.sin(yaw), left_ = side > 0;
    act(q, 'block', clip, { from, mir: left_, key: 'apex', gain: 1.5, hs: q.A.an.hopFor(clip, 'apex', clamp(ps.tgt.y - q.reach + 0.03, 0.3, (0.56 + 0.12 * q.blk) * q.jmp), 1.14), rate: 1.14, tgt: { x: q.pos.x + dx / (d || 1) * go, z: q.pos.z + dz / (d || 1) * go, yaw }, on: k => { if (k === 'land') { q.landT = 0.2; q.lobTip = false; } }, end: () => { q.lobTip = false; } });
    q.act.maxWarp = 1.3; q.act.leap = 0.35; q.act.to = Math.min(q.act.to, q.act.ev.land + 9); q.reachBall = left_ ? 0 : 1; q.lobTip = true; return false;
  }
  if (q.action !== 'block' || !airborne(q)) return false;
  if (palmGap(q) > .38) { C.track = false; return false; }
  if (!tipLob(C, q.A, ball.pos)) return false;
  // A tip changes last touch. Credit a steal and announce it only
  // when this team controls the loose ball, including a teammate's save.
  ball.poke={handler:ps.from,defender:q,pass:true};
  ps.deflected=true;
  sfx.oh(); sfx.poke(ball.pos, camera);
  cancelLobGrip(ps.to);
  ps.to.oop=null;
  ball.state='loose'; ball.lastTeam=q.team;
  const l=hyp(ball.vel.x,ball.vel.z)||1;
  ball.vel.set(dx/(d||1)*1.2+ball.vel.x/l*.8+rand(-1.2,1.2),.6,
    dz/(d||1)*1.2+ball.vel.z/l*.8+rand(-1.2,1.2));
  ps.to.noGrabT=.35; q.noGrabT=.25;
  return true;
}
// 助跑起跳：算好時間，讓「接到球那一格」剛好是球飛到的時候
function oopJump(p) {
  const q = p.oop, o = q.o, left = q.T - q.t; if (!o || !o.n) { if (left > 0.46) return; const an = p.A.an; act(p, 'dunkcatch', 'jp4', { from: 5, key: 'apex', tgt: { x: q.spot.x, z: q.spot.z, yaw: Math.atan2(-q.dir.x, -q.dir.z) }, gain: 1.8, rate: 1.05, hs: clamp(an.hopFor('jp4', 'apex', RIM_H + 0.3 - p.reach, 1.05), 0.9, 2.6), on: k => { if (k === 'land') p.landT = 0.25; } }); p.act.maxWarp = 1.8; p.act.leap = 0.6; p.reachBall = 2; return; }
  const c = db.by[o.n], j = c.j, hs = oopHs(p, o.n, j.rt), f = c.i.off - (left - p.A.an.airSec(c.i, c.i.top, hs, j.rt)) * 30 * j.rt; const f0 = q.f0 ?? j.fr[0]; if (f < f0) return; const from = Math.min(f, j.fr[1]);
  { const D = db.rootDelta(Math.round(c.s + from), Math.round(c.s + c.i.top), o.mir, {}), y = o.yaw - (D.yaw || 0), cs = Math.cos(y), sn = Math.sin(y), k = p.A.k; if (hyp(o.T.x - p.pos.x - (cs * D.x + sn * D.z) * k, o.T.z - p.pos.z - (-sn * D.x + cs * D.z) * k) > 0.95) { q.late = true; return; } }   // 沒趕到起跳點：跳了也接不到，就不跳
  act(p, 'dunkcatch', o.n, { mir: o.mir, from, rate: j.rt, key: 'top', gain: 1.6, tgt: { x: o.T.x, z: o.T.z, yaw: o.yaw }, hs, on: (k, a) => { if (k === 'top') { a.key = a.ev.rel; a.tgt = { x: o.R.x, z: o.R.z, yaw: o.yaw }; a.steer = 12; } if (k === 'land') p.landT = 0.25; }, end: () => { p.dunk = null; p.A.an.pin = null; p.A.fix = null; p.A.rim = null; } }); p.act.maxWarp = 1.8; p.act.leap = 0.35; p.A.snapT = Math.max(p.A.snapT || 0, left + 0.2);
}
// 助跑中對時：球還要多久到、照現在的動作還要多久到「接球那一格」，差太多就把助跑加快或放慢一點（騰空之後照原本的節奏，高度才對）
function oopSync(p) { const q = p.oop, a = p.act, an = p.A.an; if (!q || !a || !q.o || !q.o.n || a.ev.top == null || a.ev.off == null) return; const f = an.f, base = a.spd0 || (a.spd0 = a.spd); if (f >= a.ev.off) { a.spd = base; return; }
  const need = (a.ev.off - f) / 30 / base + an.airSec(a.c.i, a.c.i.top, a.hs, base), left = q.T - q.t - an.airSec(a.c.i, a.c.i.top, a.hs, base); a.spd = base * clamp((need - an.airSec(a.c.i, a.c.i.top, a.hs, base)) / Math.max(0.03, left), 0.85, 1.4); }
// 空中接力：如果現在接到，球會在哪裡（片段裡球相對手掌的位置，套到現在真正的手掌上）。球飛到最後 0.3 秒往這裡微調，接到那一刻球就在手上，不是隔空吸過去
const _os = [new Float32Array(3), new Float32Array(3)];
function oopSpot(t, out) { const A = t.A, an = A.an, a = an.act; if (!a || a.ev.top == null || a.c.b == null) return null; let o = null, fr = 0; for (let f = Math.max(an.f, a.ev.top); f <= a.ev.top + 4 && !o; f++) { const q = db.ball(f, a.mir, {}); if (q.wl + q.wr > 0.3) { o = q; fr = f; } } if (!o) return null;
  const y = an.root.yaw, cs = Math.cos(y), sn = Math.sin(y), k = A.k; let X = 0, Y = 0, Z = 0, W = 0; for (let h = 0; h < 2; h++) { const w = h ? o.wr : o.wl; if (w < 0.02) continue; db.palmLerp(fr, a.mir, h, _os[0]); A.palm(h, _os[1]); const dx = (o.x - _os[0][0]) * k, dy = (o.y - _os[0][1]) * k, dz = (o.z - _os[0][2]) * k; X += w * (_os[1][0] + cs * dx + sn * dz); Y += w * (_os[1][1] + dy); Z += w * (_os[1][2] - sn * dx + cs * dz); W += w; } out.set(X / W, Y / W, Z / W); return out; }
// 指尖先接觸，手臂帶球減速。球還沒進到掌心，防守者仍能碰掉這次空拋。
function startLobGrip(t) {
  const { two, hand, dir } = t.oop.o, rim = RIMV(S.attack[t.team]);
  const { x, y, z } = ball.pos;
  t.released = false;
  t.A.take(x, y, z, 'act');
  t.A.reach[0] = t.A.reach[1] = null;
  // 不沿用上一球的避身位移或抓框進度。
  t.A.fixU = 0;
  t.A.bo.fill(0);
  // Keep the displayed reach. The authored catch pose at the jump
  // apex can already be on the other side of the oncoming ball.
  const palms=new Float32Array(6);
  t.A.palm(0,palms);t.A.palm(1,palms,3);
  t.dunk = { guiding: true, padContact: true, lobAge: 0, palms, spread: t.oop.spread, style: two ? 'two' : 'one',
    hand, two, t: 0, slam: false, dir: dir.clone(), rim };
  dunkFix(t, rim);
}
function cancelLobGrip(t) {
  if (!t.dunk?.guiding) return;
  t.A.drop();
  t.A.fix = t.A.rim = t.dunk = null;
}
// 有人貼著搶的高球不一定接得牢：看接到那一刻身邊的人有多近、有沒有跳起來，還有接的人是不是站在原地才起跳
function lobMiss(t) {
  const ps = ball.pass; if (!ps || !ps.lob || ps.rolled || S.phase !== 'live' || document.body.classList.contains('lobPractice')) return false; ps.rolled = true; let c = 0;
  for (const q of opp(t)) { if (downed(q) || !q.onCourt) continue; const d = hyp(q.pos.x - t.pos.x, q.pos.z - t.pos.z); c = Math.max(c, smooth(1.3, 0.6, d) * (airborne(q) ? 1 : 0.4)); }
  ps.con = c; if (Math.random() >= clamp(0.04 + 0.5 * c + (ps.slow ? 0.1 : 0) - ((ps.from.pass || 1) - 1) * 0.2, 0.02, 0.74)) return false;
  cancelLobGrip(t); t.oop = null; ball.state = 'loose'; ball.vel.set(ball.vel.x * 0.25 + rand(-1.3, 1.3), rand(0.4, 1.4), ball.vel.z * 0.25 + rand(-1.3, 1.3)); t.noGrabT = 0.5; sfx.poke(ball.pos, camera); sfx.oh(); pbpLobMiss(t, c > 0.45); return true;
}
function oopCatch(t) {
  if (lobMiss(t)) return;
  const o = t.oop;
  t.oop = null;
  const guiding = t.dunk?.guiding;
  giveBall(t, 'pass');
  t.oopGo = true;
  if (!t.act) return;
  if (!o.o?.n) { dunkFromAir(t, o); return; }
  t.action = 'dunk'; t.actT = 0; t.shotKind = 'dunk'; t.released = false; t.sh = null; t.reachBall = null;
  if (guiding) t.dunk.guiding = false;
  else {
    const { two, hand, dir } = o.o, rim = RIMV(S.attack[t.team]);
    t.dunk = { style: two ? 'two' : 'one', hand, two, t: 0, slam: false, dir: dir.clone(), rim };
    dunkFix(t, rim);
  }
  notifyShot(t); cineQueue(t);
}

function dunkFromAir(p, o) {
  const A = p.A, an = A.an, rim = RIMV(S.attack[p.team]), e = an.act.ev, P0 = [ball.pos.x, ball.pos.y, ball.pos.z], d0 = o.dir.clone(); let t = 0; p.action = 'dunk'; p.actT = 0; p.shotKind = 'dunk'; p.released = false; p.sh = null; p.reachBall = null; p.dunk = { style: 'two', hand: 1, two: true, t: 0, dir: d0, rim }; A.bl.m = 'path'; A.bl.src = '';
  A.path = (dt, q) => { t += dt; const u = smooth(0, 0.15, t), dn = smooth(0.15, 0.25, t); q[0] = lerp(P0[0], rim.x + d0.x * 0.05, u); q[1] = lerp(P0[1], RIM_H + 0.27, u) - dn * 0.42; q[2] = lerp(P0[2], d0.z * 0.05, u); if (t > 0.21 && !p.released && ball.holder === p) p.pathRel = true; return { l: 1, r: 1, up: 1, dir: [d0.x * 0.75, 0.62, d0.z * 0.75] }; };
}

// ================= 抓框 =================
// 手指真的扣住籃框，身體像鐘擺一樣盪出去再盪回來。每個人、每種衝進來的速度，盪的樣子都不一樣
// T 吊幾秒、sw 身體往前盪幾度、fl／kn 大腿抬起／膝蓋彎幾度、ab 兩腿張開、pull 手臂伸直的程度（越小把自己拉得越高）、sp 脊椎往前捲、aa 盪到最高時手臂偏幾度、as 兩腿不對稱、tw／ro 單手時身體轉向、側傾
const HANG = {
  swing2: { two: 1, T: 1.16, sw: 60, fl: 50, kn: 72, ab: 7, pull: 0.82, sp: 5, aa: -6, as: 0.16 },      // 雙手抓框，整個人盪到快要水平
  pull2: { two: 1, T: 1.0, sw: 17, fl: 26, kn: 40, ab: 12, pull: 0.66, sp: 3, aa: -4, as: 0.10 },        // 手肘彎起來把自己往上拉，對著場內大吼
  tuck2: { two: 1, T: 1.08, sw: 30, fl: 98, kn: 104, ab: 11, pull: 0.88, sp: 12, aa: -2, as: 0.06 },      // 膝蓋收到胸前
  dangle2: { two: 1, T: 0.95, sw: 26, fl: 10, kn: 30, ab: 6, pull: 0.99, sp: -6, aa: 3, as: 0.5 },        // 手臂拉直、身體拉成一張弓
  wide1: { two: 0, T: 1.05, sw: 40, fl: 62, kn: 68, ab: 40, pull: 0.97, sp: 6, aa: 2, as: 0.14, tw: 34, ro: 16 },   // 單手吊著、兩腿大大張開
  swing1: { two: 0, T: 0.95, sw: 36, fl: 34, kn: 46, ab: 9, pull: 0.97, sp: 2, aa: 4, as: 0.7, tw: 26, ro: 11 },    // 單手順勢盪過去，一腳前一腳後
  twist1: { two: 0, T: 1.0, sw: 22, fl: 24, kn: 58, ab: 16, pull: 0.93, sp: 0, aa: 0, as: -0.5, tw: 70, ro: 9 },    // 單手吊著轉過身來面向場內
  quick1: { two: 0, T: 0.46, sw: 20, fl: 24, kn: 40, ab: 8, pull: 0.98, sp: 0, aa: 3, as: 0.4, tw: 12, ro: 7 },
  quick2: { two: 1, T: 0.5, sw: 18, fl: 22, kn: 40, ab: 8, pull: 0.95, sp: 0, aa: 0, as: 0.2 } };
const HANGSIG = { 7: ['swing1', 'twist1'], 23: ['swing2', 'dangle2'], 34: ['pull2', 'wide1'], 15: ['tuck2', 'swing1'], 20: ['dangle2', 'swing1'], 42: ['pull2', 'twist1'], 109: ['swing2', 'swing1'], 121: ['dangle2', 'wide1'], 133: ['pull2', 'swing1'], 114: ['tuck2', 'twist1'], 125: ['dangle2', 'swing1'], 150: ['swing2', 'wide1'] };
const kfv = (k, u) => { let i = 0; while (i < k.length - 2 && u > k[i + 1][0]) i++; const [a, x] = k[i], [b, y] = k[i + 1]; return x + (y - x) * smooth(a, b, u); };
// 同樣是關鍵點內插，但經過中間的點不會停一下（單調三次曲線）；m0＝一開始的速度
const kfm = (k, u, m0) => { const n = k.length; let i = 0; while (i < n - 2 && u > k[i + 1][0]) i++; const sl = j => (k[j + 1][1] - k[j][1]) / (k[j + 1][0] - k[j][0]), tg = j => { if (j === 0) return m0 ?? sl(0); if (j === n - 1) return 0; const a = sl(j - 1), b = sl(j); return a * b <= 0 ? 0 : 2 * a * b / (a + b); }, x0 = k[i][0], h = k[i + 1][0] - x0, t = clamp((u - x0) / h, 0, 1), t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * k[i][1] + (t3 - 2 * t2 + t) * h * tg(i) + (-2 * t3 + 3 * t2) * k[i + 1][1] + (t3 - t2) * h * tg(i + 1); };
const _hq = new Float32Array(16), hx_ = (o, i, a) => qaxis(o, i, 1, 0, 0, a * D2R);
// 局部旋轉＝左右轉 y、前後傾 x、側傾 z（度）
function hrot(L, b, x, y = 0, z = 0) { qaxis(_hq, 0, 0, 1, 0, y * D2R); hx_(_hq, 4, x); qmul(_hq, 8, _hq, 0, _hq, 4); qaxis(_hq, 4, 0, 0, 1, z * D2R); qmul(L, b * 4, _hq, 8, _hq, 4); }
// 載入時先跑幾次「手抓到籃框」的計算。瀏覽器第一次執行那幾段程式要現場編譯，不先跑的話，整場第一次灌籃扣下去的
// 那一格會多花十幾毫秒，手機在最關鍵的瞬間頓一下。用一個不進場景的替身，不碰任何球員的狀態。
function warmRim() {
  const p = [...roster[0], ...roster[1]].find(p => p.A && CH[p.model]); if (!p) return;
  try {
    const c = CH[p.model], A = new Actor(db, c, charMaterial(c, { pri: 0xffffff, trim: 0xffffff }), sets, 0), P = A.body.P, x = BASKET_X;
    A.an.place(x - 0.6, 0, Math.PI / 2); A.setMode('free'); A.update(1 / 60); const from = Float32Array.from(P);
    for (let n = 0; n < 16; n++) {
      for (let i = 0; i < P.length; i++) P[i] = from[i] + (i % 3 === 1 ? 1.2 : 0);
      const held = n % 2 === 0, d = { rim: { x, z: 0 }, dir: { x: 1, z: 0 }, two: n % 4 > 1, hand: 1, t: held ? 0 : 0.02, T: 0.5, tilt: 0, grip: true, gripBall: { x: x - 0.2, y: RIM_H + 0.1, z: 0 }, g: held ? null : [-1, 0] };
      Object.assign(A.bl, { on: held, x: x - 0.25, y: RIM_H + 0.12, z: 0 }); A.fixU = 0.9; A.rim = d; for (const l of A.last) l[6] = 1; A.finishAtRim(d, null);
    }
    window.__warm = 1;
  } catch (e) { console.warn('warmRim', e); }
}
function startHang(p) {
  const A = p.A, an = A.an, d = p.dunk; if (!d || !an.act) return; const P = A.body.P, rim = d.rim, s = Math.sign(rim.x), vx = p.vel.x, vz = p.vel.z, sp = hyp(vx, vz); let gx = P[0] - rim.x, gz = P[2]; const gl = hyp(gx, gz); if (gl < 0.18) { gx = d.dir.x; gz = d.dir.z; } else { gx /= gl; gz /= gl; } if (gx * s > 0.12) { gx = 0.12 * s; gz = Math.sign(gz || 1) * Math.sqrt(1 - 0.0144); }
  if(d.rev){
    // Keep the trailing shoulder on its own side of the rim. Reversing
    // the facing direction must also reverse the two grip points.
    const a=Math.atan2(d.dir.z,d.dir.x)+(d.gripTurn||0);
    gx=Math.cos(a);gz=Math.sin(a);
    if(gx*s>0){gx=0;gz=Math.sign(gz||1)}
  }
  if (d.grip) {
    d.gripBall = ball.pos.clone();
    // The held-ball solve can only slide along the ball tangent. On
    // release, clear the rail immediately, before the first swing step.
    A.protectForearms(d, false, .012);
    if(d.load){
      // Carry the released pose into the first frames of the catch.
      // The actual contact can be a finger, not the centre of the pad.
      for(let h=0;h<2;h++){
        const arm=d.load.arms[h],k=h?13:9;
        arm.start=P.slice(k*3,k*3+3);
        arm.q=A.body.D.slice(4*k,4*k+4);
      }
    }
  }
  const oh = (d.hand ? BN.LHand : BN.RHand) * 3, near2 = hyp(P[oh] - rim.x, P[oh + 2]) < 0.55 && P[oh + 1] > RIM_H - 0.5, two0 = !!d.two, two = d.two || (!d.grip && near2 && Math.random() < 0.3 && !d.rev), under = players.some(q => q !== p && q.team !== p.team && hyp(q.pos.x - P[0], q.pos.z - P[2]) < 1.0), sg = HANGSIG[p.sid ?? p.uid], L0 = sg && !p.forceHang ? sg.filter(k => !!HANG[k].two === !!two) : []; let k = p.forceHang || (L0.length && Math.random() < 0.72 ? pick(L0) : pick(two ? (sp > 2.2 ? ['swing2', 'tuck2', 'dangle2'] : ['pull2', 'dangle2', 'tuck2']) : (sp > 1.8 ? ['wide1', 'swing1', 'swing1'] : ['twist1', 'swing1', 'wide1']))); if (!p.forceHang && (p.sta < 0.25 || Math.random() < 0.12) && S.mode !== 'dunk') k = two ? 'quick2' : 'quick1';
  if(d.brace || d.rev && !p.forceHang)k=two?'quick2':'quick1';
  const H = HANG[k], face = Math.sin(an.root.yaw) * -gx + Math.cos(an.root.yaw) * -gz, out = face < -0.15, fx = out ? gx : -gx, fz = out ? gz : -gz; // out＝背對籃框灌的，盪的方向是往外
  const pv = d.pv; Object.assign(d, { t: 0, T: d.brace ? .27 : H.T * rand(0.94, 1.08), H, hk: k, two: !!H.two, late: !two0 && H.two ? (d.hand ? 0 : 1) : -1, g: [gx, gz], F: [fx, fz], yaw: Math.atan2(fx, fz), from: [P[0], P[1], P[2]], v0: [vx, pv ? clamp(pv[1], -4.5, 0.3) : an.vy || -0.6, vz], amp: clamp(0.36 + sp * 0.22, 0.36, 1.18) * rand(0.94, 1.06), ph: Math.random() < 0.5 ? 1 : -1, ch: null, under });
  { // 扣下去那一刻肩膀在抓點後面（或前面）多少，就從那個角度開始盪，連往前衝的速度一起接上——以前一律從「人在後面 26 度」開始，肩膀已經衝到框下的人會被往回拉 30 公分再盪出去
    const ia = (d.hand ? BN.RArm : BN.LArm) * 3, iL = BN.LArm * 3, iR = BN.RArm * 3, sx = d.two ? (P[iL] + P[iR]) / 2 : P[ia], sz = d.two ? (P[iL + 2] + P[iR + 2]) / 2 : P[ia + 2], ln = (A.aA + A.aB) * 0.96 + 0.085 * A.k; rimPt(d, 0, _g0); const h0 = (sx - _g0.x - _g0.ux * 0.03) * fx + (sz - _g0.z - _g0.uz * 0.03) * fz; d.aa0 = Math.asin(clamp(h0 / ln, -0.64, 0.34)) / D2R; d.av0 = clamp((vx * fx + vz * fz) / ln / D2R, -60, 240); }
  p.action = 'hang'; p.actT = 0; an.act.hold = { f: 0, r: 0.02 }; an.pin = { x: P[0], y: P[1], z: P[2] }; an.over = { L: new Float32Array(88), w: 0, inT: 0.17, outT: 0.26 }; hangPose(p, 0); if (d.ch) d.ch.v.aa = d.av0; an.pinFn = b => { if (p.dunk === d && p.action === 'hang') return hangRoot(p, b); an.pinFn = null; an.pin = null; if (an.over) an.over.out = true; A.hands = null; A.hook = null; A.reach[0] = A.reach[1] = null; };   // 動作被打斷（換場、重新開始）就收掉
}
// 籃框上某個角度的位置（籃框被往下拉時跟著下沉）
function rimPt(d, a, o) { const s = Math.sign(d.rim.x), c = Math.cos(a), n = Math.sin(a), ux = d.g[0] * c - d.g[1] * n, uz = d.g[0] * n + d.g[1] * c, r = RIM_MID, h = stage && stage.hoops[s > 0 ? 1 : 0], k = d.tilt ?? (h && h.rk || 0), dist = BOARD_X - 0.02 - (d.rim.x + ux * r) * s; o.x = s * (BOARD_X - 0.02 - dist * Math.cos(k)); o.y = RIM_H - dist * Math.sin(k); o.z = uz * r; o.ux = ux; o.uz = uz; return o; }
const _g0 = {}, _g1 = {};
// 某一點離籃框鐵管表面多遠（籃框被拉下來的角度也算進去）：手指照這個距離彎，剛好勾住、不穿進鐵裡
function rimDist(d) { const s = Math.sign(d.rim.x), hx = BOARD_X - 0.02, R = RIM_MID; return (x, y, z) => { const h = stage && stage.hoops[s > 0 ? 1 : 0], k = d.tilt ?? (h && h.rk || 0), c = Math.cos(k), n = Math.sin(k), dx = hx - x * s, dy = y - RIM_H, D = dx * c - dy * n, N = dx * n + dy * c; return Math.hypot(Math.hypot(hx - D - d.rim.x * s, z) - R, N) - 0.0095; }; }
function hangPose(p, dt) {
  const d = p.dunk, H = d.H, an = p.A.an, L = an.over.L, u = d.t / d.T, sw = H.sw * d.amp, q = T => kfv(T, u);
  const tgt = { th: kfm([[0, 2], [0.15, sw * 0.46], [0.47, sw], [0.72, sw * 0.52], [1, -5]], u, sw * 3.3), fl: q([[0, -12], [0.13, -14], [0.42, H.fl], [0.66, H.fl * 0.82], [1, 12]]), kn: q([[0, 56], [0.13, 64], [0.42, H.kn], [0.70, H.kn * 0.9], [1, 24]]), ab: q([[0, 4], [0.12, 5], [0.42, H.ab], [0.74, H.ab * 0.85], [1, 7]]), aa: q([[0, d.aa0 ?? -26], [0.2, lerp(d.aa0 ?? -26, H.aa, 0.58)], [0.47, H.aa], [1, 0]]), ln: q([[0, 0.96], [0.2, 0.985], [0.44, H.pull], [0.74, H.pull * 0.45 + 0.54], [1, 0.99]]), sp: q([[0, -8], [0.16, -7], [0.45, H.sp], [1, -3]]), tw: q([[0, 0], [0.45, H.tw || 0], [1, (H.tw || 0) * 0.7]]), ro: q([[0, 0], [0.4, H.ro || 0], [1, (H.ro || 0) * 0.4]]) };
  let C = d.ch; if (!C) { C = d.ch = { v: {} }; for (const k in tgt) { C[k] = tgt[k]; C.v[k] = 0; } } if (dt > 0) for (const k in tgt) { const hl = k === 'fl' || k === 'kn' ? 0.085 : k === 'ab' ? 0.1 : 0.06, y = 1.3863 / hl, j0 = C[k] - tgt[k], j1 = C.v[k] + j0 * y, e = Math.exp(-y * dt); C[k] = e * (j0 + j1 * dt) + tgt[k]; C.v[k] = e * (C.v[k] - j1 * y * dt); }
  // 雙肩分擔下墜的負荷。骨盆先轉，胸廓反向，手上的兩個接觸點保持不動。
  const load=smooth(.065,.26,d.t)*(1-smooth(.76,1,u));
  const shift=load*d.ph*Math.sin((u-.16)*Math.PI*2);
  const hs = d.hand ? -1 : 1, tw = d.two ? 6*shift : -C.tw * hs, ro = d.two ? 3.5*shift : C.ro * hs, yaw = an.root.yaw / D2R + tw * 0.65, as = H.as * d.ph, sh = Math.sin(d.t * 8.2 + d.ph) * 2.2 * Math.min(1, d.t * 5);
  hrot(L, BN.Hips, -C.th, yaw, ro); hrot(L, BN.Spine, C.sp * 0.9, tw * 0.10, -ro * 0.2); hrot(L, BN.Chest, C.sp, tw * 0.12, -ro * 0.25); hrot(L, BN.UpperChest, C.sp * 0.8, tw * 0.13, -ro * 0.3); hrot(L, BN.Neck, C.th * 0.22 + 4, 0, -ro * 0.2); hrot(L, BN.Head, C.th * 0.26 + 4, 0, -ro * 0.2);
  for (let h = 0; h < 2; h++) { const g = h ? -1 : 1, a = 1 + as * g, iu = h ? BN.RUpLeg : BN.LUpLeg; hrot(L, iu, -(C.fl * (C.fl > 0 ? a : 1 + as * g * 0.5)) + sh * g, C.ab * 0.55 * g, C.ab * g); hrot(L, iu + 1, Math.max(6, C.kn * (1 - as * g * 0.35)), 0, 0); hrot(L, iu + 2, 30 - C.kn * 0.08 + sh * g * 0.6, 0, -C.ab * 0.15 * g); hrot(L, iu + 3, 6, 0, 0); const ia = h ? BN.RArm : BN.LArm; const active=d.two || h===d.hand;
    const lift=active ? 20+6*smooth(.06,.225,d.t)-3.5*load*(1-C.ln)*3-2*shift*g : 4;
    hrot(L, ia - 1, 0, 0, lift*g); hrot(L, ia, 0, -12 * g, (d.two || h === d.hand ? 66 : -52) * g); hrot(L, ia + 1, 0, -(d.two || h === d.hand ? 14 : 34) * g, 0); hrot(L, ia + 2, 0, 0, 0); }
}
// 由抓住的那隻手（或兩手中間）反推骨盆位置：肩膀吊在籃框下面
function hangRoot(p, b) {
  const d = p.dunk, C = d.ch, A = p.A, P = b.P, a = A.aA + A.aB, ln = a * C.ln + 0.085 * A.k - (d.grip ? .032*smooth(.06,.155,d.t) : 0), aa = C.aa * D2R, ia = (d.hand ? BN.RArm : BN.LArm) * 3, iL = BN.LArm * 3, iR = BN.RArm * 3; rimPt(d, 0, _g0); const sx = d.two ? (P[iL] + P[iR]) / 2 : P[ia], sy = d.two ? (P[iL + 1] + P[iR + 1]) / 2 : P[ia + 1], sz = d.two ? (P[iL + 2] + P[iR + 2]) / 2 : P[ia + 2];
  const tx = _g0.x + _g0.ux * 0.03 + d.F[0] * Math.sin(aa) * ln, ty = _g0.y - Math.cos(aa) * ln, tz = _g0.z + _g0.uz * 0.03 + d.F[1] * Math.sin(aa) * ln, f = d.from, v = d.v0, X = b.root[0] + tx - sx, Y = b.root[1] + ty - sy, Z = b.root[2] + tz - sz;
  if (!d.r0) { const gap = f[1] - Y, vy = Math.min(v[1], 0); d.r0 = [f[0] - X, f[2] - Z, clamp(gap > 0 ? (vy + Math.sqrt(vy * vy + 19.6 * gap)) / 9.8 : 0, 0.09, 0.3)]; }   // 起始誤差、掉到手臂拉直要幾秒（照當時的下墜速度與重力算）
  const tc = d.r0[2], q = smooth(0, 0.16, d.t), qv = smooth(Math.max(0, tc - 0.13), tc + 0.03, d.t), t = Math.min(d.t, tc + 0.03); b.root[0] = X + d.r0[0] * (1 - q); b.root[1] = lerp(f[1] + v[1] * t - 4.9 * t * t, Y, qv); b.root[2] = Z + d.r0[1] * (1 - q);
  const n = A.an.pin;
  if (n) {
    // 記住最後幾格的骨盆速度。放手時不能又套用起跳片段的前衝速度。
    const dt=d.t-(n.at||0);
    if(dt>0 && dt<.1){
      const mix=1-Math.exp(-dt/.055);
      n.vx=lerp(n.vx||0,(b.root[0]-n.x)/dt,mix);
      n.vy=lerp(n.vy||0,(b.root[1]-n.y)/dt,mix);
      n.vz=lerp(n.vz||0,(b.root[2]-n.z)/dt,mix);
    }
    n.at=d.t;
    n.x=b.root[0];n.y=b.root[1];n.z=b.root[2];
  }
}
function updateHang(p, dt) {
  const d = p.dunk, A = p.A, an = A.an; if (!d || !an.pin || !an.over) return; d.t += dt;
  if (d.grip) {
    // 力量在手掌壓上鐵圈後才傳到籃板。模擬與渲染共用同一角度。
    const t=d.t;
    d.tilt=smooth(.077,.188,t)*(.10+.055*Math.sin(t*9)*Math.exp(-t*2.2));
    if (A.rim) A.rim.square=1-smooth(.015,.15,t);
  }
  if (d.T > 1.05 && !d.said && d.t > 0.85) { d.said = true; cast(['hangl'], { pri: 3, ttl: 0.6, pr: 0.45, cd: 150 }); } const e = wrap(d.yaw - an.root.yaw); an.root.yaw = wrap(an.root.yaw + e * (1 - damp(0.09, dt))); hangPose(p, dt); an.root.x = an.pin.x; an.root.z = an.pin.z; const y = an.root.yaw, lx = Math.cos(y), lz = -Math.sin(y);
  for (let h = 0; h < 2; h++) { const g = h ? -1 : 1; if (d.two || h === d.hand) { const a0 = d.two ? 0.66 : 0.14, a1 = rimPt(d, a0, _g1), sd = a1.ux * lx * g + a1.uz * lz * g; if (sd < d.g[0] * lx * g + d.g[1] * lz * g) rimPt(d, -a0, _g1); const G1 = _g1, lt = h === d.late; A.reach[h] = { x: G1.x + G1.ux * 0.0100, y: G1.y - 0.002, z: G1.z + G1.uz * 0.0100, w: lt ? smooth(0, 0.2, d.t) : 1, hl: lt ? lerp(0.06, 0.008, smooth(0.14, 0.3, d.t)) : d.t < 0.06 ? 0.016 : 0.008, n: [-G1.ux, -0.04, -G1.uz], o: 1, po: [0.114 * A.k * g, -0.0145 * A.k, 0.010 * A.k], pole: [lx * g * 0.8 + d.F[0] * 0.5, -0.2, lz * g * 0.8 + d.F[1] * 0.5] }; }
    else if(d.grip) A.reach[h]=null;
    else {
      // 沒抓框的手隨身體擺盪，肘部落後軀幹，回擺時手腕再收回。
      const P=A.body.P, i=(h?BN.RArm:BN.LArm)*3, r=(A.aA+A.aB)*.90;
      const swing=Math.sin((d.ch.th-.065*d.ch.v.th)*D2R), lift=smooth(.025,.31,d.t);
      const out=.48+.13*swing, front=.28-.66*swing, down=.85-.25*swing;
      A.reach[h]={x:P[i]+(lx*g*out+d.F[0]*front)*r, y:P[i+1]-down*r,
        z:P[i+2]+(lz*g*out+d.F[1]*front)*r, w:.95*lift, hl:.066,
        n:[-lx*g,.10+.32*swing,-lz*g], pole:[lx*g*.7-d.F[0]*.7,-.2,lz*g*.7-d.F[1]*.7]};
    }
  }
  if (A.rim) { A.rim.w = 1 - smooth(0, 0.05, d.t); if (d.t > (d.grip ? .15 : .06) && d.late < 0) A.rim = null; else if (d.t > 0.3) A.rim = null; }   // 手落到籃框上的那幾格不再被「手不要碰到框」往上推（兩邊互拉，手會在框上跳）
  if (!d.rd) d.rd = rimDist(d); A.hook = [0, 1].map(h => (d.two || h === d.hand) && d.t > (h === d.late ? 0.27 : 0.075) && d.t < d.T - 0.07 ? d.rd : null);
  A.hands = d.two ? ['open', 'open'] : d.hand ? ['relax', 'open'] : ['open', 'relax']; if (d.t > d.T) endHang(p);   // 手先張開越過籃框，再收手指勾住；要放之前先鬆開手指
}
// 鬆手：手指張開、手往外離開籃框，人才往下掉，不會從鐵管裡面拔出來
function letGo(p, d) { const A = p.A; if (d.grip) d.releasedGrip=true; p.unhook = { t: 0, tilt:d.tilt, L: [0, 1].map(h => d.two || h === d.hand ? { ...A.reach[h] } : null) }; }
function unhooking(p, dt) { const q = p.unhook, A = p.A; if (!q) return; q.t += dt; if(p.dunk?.grip) p.dunk.tilt=q.tilt*(1-smooth(.025,.15,q.t)); if (q.t > 0.2 || !A.an.act) { p.unhook = null; A.reach[0] = A.reach[1] = null; A.hands = null; return; } const o = smooth(0, 0.09, q.t) * 0.10, y = 0.02 - 4.9 * Math.max(0, q.t - 0.04) ** 2 * 1.4; for (let h = 0; h < 2; h++) { const L = q.L[h]; if (L) A.reach[h] = { ...L, x: L.x - L.n[0] * o, y: L.y + y, z: L.z - L.n[2] * o, w: 1 - smooth(0.13, 0.2, q.t), hl: 0.008 }; } A.hands = ['open', 'open']; }
function endHang(p) { const A = p.A, an = A.an; if (p.dunk) letGo(p, p.dunk); A.reach[0] = A.reach[1] = null; A.hook = null; an.pinFn = null; if (an.over) an.over.out = true; an.unpin(); if (an.act) { an.act.hold = null; an.act.on = k => { if (k === 'land') p.landT = 0.3; }; } p.action = 'dunk'; }


// ================= 抄截、背打、運球招式 =================
// 對方的球正在傳：按抄球就伸手去攔。球會從手搆得到的地方經過才攔得到，而且手要真的碰到球（runCut）；搆不到的也會伸手，只是撲空
function passSwipe(p) {
  const ps = ball.pass; if (!isUser(p) || ball.state !== 'pass' || !ps || ps.from.team === p.team || S.phase !== 'live' || globalThis.OLDKEYS) return false; p.stealCD = 0.7;
  const rx = ball.pos.x - p.pos.x, rz = ball.pos.z - p.pos.z, vx = ball.vel.x - p.vel.x, vz = ball.vel.z - p.vel.z, tc = clamp(-(rx * vx + rz * vz) / (vx * vx + vz * vz + 1e-3), 0, 9), dc = hyp(rx + vx * tc, rz + vz * tc), y = ball.pos.y + ball.vel.y * tc - 4.9 * tc * tc;
  if (tc < 0.5 && tc < ps.T - ps.t + 0.03 && dc < 0.95 && y > 0.3 && y < p.reach + 0.08) { const B = ballAt(tc, V3()); ps.cut = { q: p, t: ps.t + tc, x: B.x, y: B.y, z: B.z, p: 1, w: 1, jump: false, ok: Math.random() < clamp(0.95 - 0.5 * dc, 0.3, 0.85) * Math.min(1.1, p.def), clean: Math.random() < 0.55 }; return true; }
  const a = wrap(Math.atan2(rx, rz) - p.facing); p.action = 'steal'; p.actT = 0; p.stealHand = a > 0 ? 0 : 1; if (Math.abs(a) < 1.9) p.A.an.overlay('gst', { from: 15, to: 32, rate: 1.35, bones: 13, inT: 0.05, outT: 0.16, mir: p.stealHand === 0 }); return true;
}
function doSteal(p) {
  if (p.stealCD > 0 || !canAct(p)) return; scNote(p, 'df', 's', 0.95); if (passSwipe(p)) return; p.stealCD = 0.9; p.action = 'steal'; p.actT = 0; p.stealHand = Math.random() < 0.5 ? 0 : 1; const h = ball.holder; if (!h || h.team === p.team || S.phase !== 'live') return;
  const dx = h.pos.x - p.pos.x, dz = h.pos.z - p.pos.z, d = hyp(dx, dz); { const a = wrap(Math.atan2(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) - p.facing); p.stealHand = a > 0 ? 0 : 1; p.A.an.overlay('gst', { from: 15, to: 32, rate: 1.35, bones: 13, inT: 0.05, outT: 0.16, mir: p.stealHand === 0 }); } if (d > 1.6) { p.slowT = 0.3; return; }
  if (airborne(h) || h.action === 'shoot') { if (Math.random() < .35) beginSwipe(p,h,true); else p.slowT=.5; return; }
  const behind = fwd(h).dot(V3(-dx, 0, -dz).normalize()) < -0.3; let ch = 0.24 * p.def / h.handle * (p.team === 1 ? D().steal : 1); if (!h.drib) ch *= 0.6; ch *= smooth(1.45, 1.0, hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z));   // 球在手臂搆不到的地方就抄不到
  // 一直伸手的人越來越難抄到：對方看得出來，把球護到另一邊；伸手多了也容易打到手
  const rn = (p.reachN || 0) * Math.exp(-(S.gameT - (p.reachAt ?? -99)) / 5); p.reachN = rn + 1; p.reachAt = S.gameT; ch /= 1 + 0.75 * rn;
  if (Math.random() < ch) {
    beginSwipe(p,h);
  } else {
    p.slowT = 0.45; if (Math.random() < Math.min(0.5, (behind ? 0.35 : isUser(p) ? 0.15 : 0.3) + 0.08 * rn)) beginSwipe(p,h,true);
    else if (!isUser(h) && h.drib && !h.action && !h.post && S.fc && d < 1.6 && distB(h) > 2.5 && Math.random() < 0.6) { h.plan = { k: 'drive', t: 0.9, sp: true }; h.burstT = Math.max(h.burstT || 0, 0.3); h.decT = 0; }   // 他撲空、重心在前面：趁這一下過他
  }
}
// Winning the reach roll opens an opportunity. A defender on the far
// shoulder cannot dislodge the ball until the reaching hand gets to it.
function beginSwipe(p,h,penalty=false){
  const sweep=p.swipe??={p,at:V3()};
  sweep.h=h;sweep.hand=p.stealHand;sweep.track=false;sweep.penalty=penalty;
  (ball.swipes??=[]).push(sweep);
}
// A risky reach is not a whistle. The reaching forearm or palm
// must actually meet the ball handler's torso or arm. Exclude the
// hand on the ball and inadvertent contact by the other arm.
function reachContact(sweep){
  const {p,h,hand}=sweep,a=p.A,d=h.A,P=a.body.P,Q=d.body.P;
  const palm=sweep.palm??=new Float32Array(6),w=hand?BN.RHand:BN.LHand;
  for(let j=0;j<3;j++)palm[j]=P[3*w+j];
  a.palm(hand,palm,3);
  const width=.049*a.k;
  const hit=(i,j,r)=>Math.min(segGap(P,w-1,w,Q,i,j),segGap(palm,0,1,Q,i,j))<=width+r*d.k;
  return hit(0,4,TORSO) || hit(BN.LHand-2,BN.LHand-1,.065) || hit(BN.RHand-2,BN.RHand-1,.065) ||
    hit(BN.LHand-1,BN.LHand,.049) || hit(BN.RHand-1,BN.RHand,.049);
}
// Called after both actors have skinned their hands and the live dribble
// has advanced. A pass, shot or change of possession cancels the reach.
function checkSwipes(){
  const list=ball.swipes,h=ball.holder;
  for(let i=list.length-1;i>=0;i--){
    const sweep=list[i],{p,hand,at}=sweep;
    if(S.phase!=='live' || h!==sweep.h || p.action!=='steal' || p.actT>.29 ||
       p.hidden || !p.onCourt || !p.A || !h?.A ||
       !sweep.penalty && (airborne(h) || h.action==='shoot' || h.action==='layup' || h.action==='dunk')){
      list.splice(i,1);continue;
    }
    if(p.actT<.04)continue;
    if(sweep.penalty){
      if(!reachContact(sweep))continue;
      list.length=0;
      const shot=h.action==='shoot',finish=h.action==='layup' || h.action==='dunk';
      if(shot || finish)callFoul(p,h,'shoot',shot && isThreeSpot(h.pos.x,h.pos.z,h.team)?3:2);
      else callFoul(p,h,'reach');
      return;
    }
    at.copy(ball.pos);
    if(!tipLob(sweep,p.A,at,hand))continue;
    const dx=h.pos.x-p.pos.x,dz=h.pos.z-p.pos.z,d=hyp(dx,dz)||1;
    sfx.oh();if(p.team===0)buzz(35);
    h.slowT=.4;h.noGrabT=.5;
    if(h.action==='pass'){h.action=null;h.passTo=null;h.passYaw=null}
    if(h.mv){
      if(h.A.an.act)h.A.an.endAct();
      h.mv=null;h.action=null;
    }
    pokeLoose(h,p);
    ball.pos.copy(at);
    const side=rand(-1.4,1.4);
    ball.vel.set((-dx*2.2-dz*side)/d,1.2,(-dz*2.2+dx*side)/d);
    p.noGrabT=.12;
    return;
  }
}
function enterPost(p) { if (!canAct(p) || ball.holder !== p) return; if (!p.drib && !startDribble(p)) return; p.post = { t: 0, dur: rand(1.1, 2.9), away: 0 }; }
// 背框單打的身體：面向外、寬站蹲低，球在遠離防守者那隻手；往籃框推＝一步一步往後頂，不推＝原地護球晃肩。一段播完接下一段，隨時可以出手、傳球、轉身
function updatePost(p, dt) {
  const an = p.A.an, on = an.act && an.act.post; if (on && p.post) p.post.t += dt; if (p.action) return; if (!p.post || ball.holder !== p || (S.phase !== 'live' && S.phase !== 'practice')) { if (on && !p.A.bl.fly) an.endAct(); return; }
  if (an.act || p.A.bl.fly || !p.drib || p.queue) return; const B = V3(basketX(p.team) - p.pos.x, 0, -p.pos.z).normalize(), d = distB(p), yaw = Math.atan2(B.x, B.z) + Math.PI; if (Math.abs(wrap(yaw - p.facing)) > 0.75) return;
  const back = d > 1.9 && (isUser(p) ? inp.mag > 0.25 && inp.x * B.x + inp.z * B.z > 0.25 : p.post.t < 9), n = back ? 'poB' : 'poI', c = db.by[n], A = an.play(n, { from: 0, to: back ? 35 : 44, mir: p.A.hand === 0, tgt: { yaw }, gain: 1.15, rate: rand(1.02, 1.12) }); A.key = c.s + 30; A.post = true; p.A.bl.soft = 0.2;
}
function dreamShake(p) { // 夢幻腳步：背打中突然轉身
  if (!canAct(p)) return; if (p.A.bl.fly) { p.queue = { fn: () => dreamShake(p), t: 0.42 }; return; } const g = guardOf(p); p.post = null; p.moveCD = 0; const B = V3(basketX(p.team) - p.pos.x, 0, -p.pos.z).normalize(), sd = p.A.hand ? 1 : -1; doMove(p, 'spin', null, V3(B.x * 0.85 + B.z * sd * 0.5, 0, B.z * 0.85 - B.x * sd * 0.5).normalize());
  if (g && hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z) < 2 && Math.random() < 0.42 * p.handle * p.postA / g.def + 0.12) { g.slowT = 0.95; }
}
// 玩家的運球招式：快點一下「球鞋」時看搖桿在螢幕上的方向
//  不推＝原地胯下　左／右＝換手運球往那邊切　左下／右下＝胯下運球　正下＝背後運球　正上＝猶豫步　左上／右上＝後撤步　連按兩下＝轉身
function userMove(p, dt) {
  if (inp.footHold && !p.action && !p.post && !p.queue && !p.appr && S.fc) {
    if (distB(p) < 4.6) enterPost(p);
    else if (S.phase === 'live') jabStep(p);
    return;
  }
  if (inp.b4Down && !p.action && p.post) return dreamShake(p);
  // 已經收球（不能再運）：快點球鞋＝傳球假動作，往搖桿方向的隊友（沒推就往面向的那邊）
  if (inp.b4Down && ball.holder === p && !p.drib && p.usedDrib && !p.action && S.phase === 'live') { passFake(p, passTarget(p, inp.mag > 0.3 ? { x: inp.x, z: inp.z } : { x: Math.sin(p.facing), z: Math.cos(p.facing) })); return; }
  if (inp.b4Down && p.action === 'jab') { p.A.an.endAct(); p.action = null; }
  p.tapT = (p.tapT || 0) - dt;
  p.spinQ = (p.spinQ || 0) - dt;
  // 原地連拍只在另一手接穩後續拍。連招意圖綁在本次動作，失去球權即失效。
  if (inp.b4Down && inp.mag < .3 && !p.post) {
    p.tapT = p.spinQ = 0;
    // 保留下一次換腳和一次提早按下的連拍，避免一口氣排好幾秒的招式。
    const chain = p.queue?.stationary ? p.queue : p.pre?.stationary ? p.pre :
      p.mv?.A.stationary && p.A.an.act === p.mv.A ? p.mv : null;
    if (chain) chain.repeat = Math.min(2, chain.repeat + 1);
    else if (!p.queue && !p.pre && !p.appr) doMove(p, 'cross');
    return;
  }
  // 兩下可能橫跨第一拍的起步、飛球和收球，第二下記到下一個適合轉身的接觸點。
  if (inp.b4Down && p.tapT > 0 && (p.mv || p.pre || p.queue?.move || p.drib && !p.action)) p.spinQ = .75;
  if (p.spinQ > 0) {
    if (p.A.bl.fly || airborne(p) || (p.action && p.action !== 'move')) return;
    if (p.mv?.kind === 'spin') { p.spinQ = 0; return; }
    if (p.queue?.move) p.queue = null;
    p.pre = null; p.spinQ = p.moveCD = p.tapT = 0; p.action = null;
    doMove(p, 'spin', null, inp.mag > .3 ? { x: inp.x / inp.mag, z: inp.z / inp.mag } : null);
    return;
  }
  if (!inp.b4Down) return;
  p.tapT = 0.42;
  const a = Math.atan2(-inp.z, inp.x) * 180 / Math.PI, dir = { x: inp.x / inp.mag, z: inp.z / inp.mag }; let kind;
  if (a > 60 && a < 120) kind = 'hesi'; else if (a < -60 && a > -120) kind = 'behind'; else if ((a >= 30 && a <= 60) || (a >= 120 && a <= 150)) kind = 'stepback'; else if ((a <= -30 && a >= -60) || (a <= -120 && a >= -150)) kind = 'cross'; else kind = 'xover';
  doMove(p, kind, null, dir);
}
// 招式＝整段真人動作（蓄勢踩步 → 換手 → 蹬地出去）。n 片段、h 原本運球的手（0 左 1 右）、f 切入點範圍、r 球離手、c 另一隻手接到、to 結束、v 適合的入速（公尺／秒）、sp 播放速度；數字是片段幀（30 fps）
const MOVES = {
  xover: [
    { n: 'cx1', h: 1, f: [0, 9], r: 19, c: 27, to: 45, v: [0, 1.9], sp: 1.3, fast: 1.18 }, // 往持球手那側踏大步騙、壓低、球貼地換手、往另一邊炸出去（站著、慢跑）
    { n: 'cx2', h: 1, f: [0, 6], r: 11, c: 19, to: 35, v: [5.2, 9], sp: 1.15, run: true }, // 跑動中外側腳一踩、整個人往另一邊跨
    { n: 'cx3', h: 1, f: [0, 4], r: 8, c: 16, to: 32, v: [5.2, 9], sp: 1.12, run: true }],
  dbl: [{ n: 'cdb', h: 1, f: [0, 11], r: 13, c: 36, to: 56, v: [0, 1.9], sp: 1.45, same: true }], // 連續兩次換手，球回到原本那隻手再切
  hesi: [ // 猶豫步：急停、身體挺起來像要投籃，停一拍再壓低加速過去（跑動中從急停開始，站著直接挺起來）
    { n: 'hs1', h: 1, f: [0, 5], r: 4, c: 14, to: 53, v: [1.6, 9], sp: 1.42, same: true },
    { n: 'hs1', h: 1, f: [13, 17], r: 34, c: 40, to: 53, v: [0, 1.6], sp: 1.42, same: true }],
  cross: [ // 跑動中的胯下：腿前後張開的那一步，球從兩腿中間穿過去
    { n: '102_14', h: 1, f: [6, 11], r: 15, c: 21, to: 28, v: [1.8, 4.6], sp: 1.18, run: true, via: { r: [-0.25, 0.56, -0.10], c: [0.40, 0.64, -0.30] } },
    { n: 'lg1', h: 0, f: [16, 19], r: 24, c: 28.5, to: 37, v: [2.8, 9], sp: 1.1, run: true, via: { r: [0.10, 0.58, -0.22], c: [-0.60, 0.66, -0.16] } },
    { n: 'llegturn_35', h: 1, f: [12, 17], r: 22.5, c: 26.5, to: 33, v: [0.3, 1.9], sp: 1.22 },
    { n: '044_006pickle_lleg_2', h: 1, f: [9, 13], r: 17.5, c: 21, to: 27, v: [0, 1.0], sp: 1.2 },
    { n: '044_006pickle_lleg_2', h: 0, f: [29, 33], r: 38, c: 42, to: 48, v: [0, 1.0], sp: 1.2 }],
  behind: [
    { n: 'pick2back_7', h: 1, f: [54, 59], r: 63.5, c: 70.5, to: 77, v: [0, 1.4], sp: 1.3 },
    { n: 'pick2back_7', h: 0, f: [77, 82], r: 86, c: 92, to: 98, v: [0, 1.4], sp: 1.3 }],
  spin: [
    { n: '102_11', h: 1, f: [0, 4], r: 9.5, c: 18.5, to: 27, v: [0, 9], sp: 1.25 },
    { n: '102_12', h: 1, f: [1, 5], r: 14, c: 20.5, to: 29, v: [0, 9], sp: 1.25 }],
};
function clipSpeed(m, f) { const c = db.by[m.n], D_ = db.rootDelta(c.s + f, Math.min(c.s + f + 3, c.e - 1), false, {}); return hyp(D_.x, D_.z) * 10; }
// 依入速、運球手、目前姿勢挑片段與切入幀（避免連續用同一段）
function pickMove(p, kind, h0, stationary) {
  const an = p.A.an, k = p.A.k, v = speedOf(p) / k, bl = p.A.bl, fly = bl.fly; let best = null;
  for (const m of MOVES[kind]) {
    // 原片第二拍是從同一條腿後方送回。左右手都用由前往後的第一拍，
    // 由持球手決定整套骨架的鏡像，接球手同側的腳輪流向前跨。
    if (stationary && (m.n !== '044_006pickle_lleg_2' || m.h !== 1)) continue;
    if (m.run && (isUser(p) || v < m.v[0])) continue; // 跑動中順勢換手只給電腦快攻用；玩家按了就先急停、壓低，看得出來是 crossover
    const c = db.by[m.n], mir = m.h !== h0, brk = m.v[1] < 2 && v > m.v[1], ve = brk ? m.v[1] : v, out = (brk ? 0.3 : Math.max(0, m.v[0] - v, v - m.v[1]) * 1.3) + (p.lastClip === m.n + m.h ? 0.45 : 0) + Math.random() * 0.3;
    for (let f = m.f[0]; f <= m.f[1]; f++) { const i = c.s + f, cv = clipSpeed(m, f) * m.sp, inAir = db.bs[i] === 3; let sync = !fly; if (inAir && fly) { const e = c.ev[db.be[i]], rem = (c.s + e[2] - i) / 30 / m.sp, to = (e[3] === 'R' ? 1 : 0) ^ (mir ? 1 : 0); sync = to === bl.to && Math.abs(rem - bl.T) < 0.09; } const cost = out + an.poseCost(i, mir) * 0.045 + Math.abs(ve - cv) * 0.22 + (inAir === fly ? (sync ? 0 : 0.5) : fly ? 0.25 : 0.6); if (!best || cost < best.cost) best = { cost, m, f, mir, cv, sync }; }   // sync：球在半空中時，切進去的那一格球也剛好在半空中、差不多同時回到同一隻手
  }
  best.s0 = clamp(v / Math.max(0.6, best.cv), 0.7, 1.4); return best;
}
function doMove(p, kind, side, dir, repeat = 0) {
  if (p.moveCD > 0 || !canAct(p) || ball.holder !== p || p.post) return; if (!p.drib && !startDribble(p)) return;
  const bx = basketX(p.team), B = V3(bx - p.pos.x, 0, -p.pos.z).normalize(), h0 = p.A.hand, lf = V3(Math.cos(p.facing), 0, -Math.sin(p.facing)), fw = V3(Math.sin(p.facing), 0, Math.cos(p.facing)), v = speedOf(p); let toSide = h0 ? 1 : -1; // 換手後往另一隻手那一側（+1＝往左）
  if (kind === 'xover' && dir && (dir.x * lf.x + dir.z * lf.z) * toSide < -0.45) kind = 'dbl'; // 想往運球手那一側切：連續換手兩次再過去
  const stationary = kind === 'cross' && !dir && isUser(p);
  const P = kind === 'stepback' ? null : pickMove(p, kind, h0, stationary);
  if (P && !P.sync && p.A.bl.T > .06) {
    // 等待這一拍回手期間若再按一次，兩次換手按順序完成。
    const q = { move:true, stationary, repeat, t:Math.min(.45, p.A.bl.T+.08) };
    q.fn = () => doMove(p, kind, side, dir, q.repeat);
    p.queue = q;
    return;
  }
  // 先減速才能接的動作，在真正開始後才算一次連招。
  if (P && v > P.m.v[1] + .5 && P.m.v[1] < 2 && !p.pre?.done) {
    p.pre = { t: 0, kind, dir, stationary, repeat, max: P.m.v[1] + .4 }; return;
  }
  p.combo = p.lastMoveT > 0 && p.lastMove !== kind ? Math.min(3, (p.combo || 1) + 1) : 1;
  p.lastMove = kind; pbpMove(p, kind); p.lastMoveT = 1.2; p.moveKind = kind; if (isUser(p)) { tutEv('move'); if (stationary || kind === 'xover' || kind === 'dbl') tutEv('xover'); }
  if (kind === 'stepback') return stepBack(p, B);
  const m = P.m, c = db.by[m.n], an = p.A.an, same = !!m.same; if (same) toSide = -toSide; p.lastClip = m.n + m.h;
  // 出去的方向：有推搖桿就照搖桿；沒推就往換手後那一側斜切
  let Dv; const ahead = v > 1.2 ? fw : B; if (dir && !(v > 1.2 && dir.x * fw.x + dir.z * fw.z > 0.86)) Dv = V3(dir.x, 0, dir.z); else { const w = kind === 'behind' ? 0.35 : kind === 'hesi' || kind === 'dbl' ? 0.45 : kind === 'cross' ? 0.45 : 0.72; Dv = ahead.clone().addScaledVector(lf, toSide * w).normalize(); }
  { const t = p.pos.clone().addScaledVector(Dv, 2.4); if (Math.abs(t.z) > HZ - 0.35) Dv.z = Math.abs(p.pos.z) > HZ - 1.2 ? 0 : -Dv.z * 0.6; if (Math.abs(t.x) > HX - 0.35) Dv.x = 0; if (S.fc && Math.abs(t.x) < 0.7 && Math.abs(p.pos.x) < 3) Dv.x = S.attack[p.team]; Dv.normalize(); }
  const D1 = db.rootDelta(c.s + Math.round(m.c), Math.min(c.s + m.to, c.e - 1), P.mir, {}), yawOut = Math.atan2(Dv.x, Dv.z), turnAll = Math.abs(wrap(yawOut - p.facing));
  p.pre = null; const A = an.play(m.n, { from: P.f, to: m.to, mir: P.mir, key: c.s + Math.round(m.c), ws: c.s + Math.min(m.r - 3, P.f + 5), gain: 1.35, tgt: { yaw: yawOut - D1.yaw }, rate: stationary ? 1.02 : m.sp, s0: P.s0, fast: m.fast && { to: c.s + m.r - 1, r: m.fast } }); A.tgt.yaw = wrap(A.tgt.yaw);
  A.handleMove=true;
  if (stationary) {
    // 隨錄製的步幅移重心，停在原坐標，保留自由轉向、碰撞推擠和腳底鎖定。
    A.stationary = true;
    A.tgt = null;
    A.driftX = A.driftZ = 0;
    p.burstT = 0;
    steer(p, 0, 0, p.facing);
  }
  // Behind the back uses a rear bounce, out of the path of the heels.
  if(kind==='behind'){
    const side=m.h ? -1 : 1;
    A.via={r:[side*.39,.68,-.34],c:[-side*.42,.65,-.30],fr:c.s+m.r,fc:c.s+m.c};
  }
  if(kind==='cross' && !m.via){
    // Send the bounce through the stance. The receiving hand waits just
    // outside the hip instead of reaching down through the leading thigh.
    const side=m.h?-1:1;
    A.via=stationary
      ? {r:[side*.315,.685,.435],c:[-side*.425,.74,-.25],fr:c.s+m.r,fc:c.s+m.c}
      : {r:[side*.36,.66,.29],c:[-side*.41,.72,-.22],fr:c.s+m.r,fc:c.s+m.c};
  }
  if (m.via) A.via = { ...m.via, fr: c.s + m.r, fc: c.s + m.c }; if (kind === 'spin' && turnAll < 1.4) A.gain = 1.1;
  p.action = 'move'; p.actT = 0; p.act = A; p.A.bl.soft = 0.25; p.mv = { A, release:c.s+m.r, c: c.s + m.c + 1.5, kind, Dv, toSide, same, repeat, hit: false }; p.moveCD = 0.12; p.moveOn = 0; p.queue = null;
  if(!stationary && ['xover','cross','dbl','hesi'].includes(kind))A.cut=p.mv;
  if (!stationary) biteCheck(p, kind, lf.clone().multiplyScalar(-toSide));
}
// 招式進行中：接到球後就能接下一個動作（投籃、傳球、連續換手），結束後短暫爆發加速
function updateMove(p, dt) {
  const M = p.mv; if (!M) return;
  const an = p.A.an, on = an.act === M.A;
  // 招式做到一半玩家按了投籃：球在手上就直接收球出手，球還在換手的路上就加快接住；轉身要轉完才能投
  if (on && p.action === 'move' && p.buf?.k === 1 && isUser(p) && !globalThis.OLDSHOT) {
    if (!p.A.bl.fly && M.kind !== 'spin' && ball.holder === p) { p.mv = p.action = null; p.burstT = 0; p.A.setMode('drib'); return; }
    if (!M.hurry) { M.hurry = true; M.A.spd *= M.kind === 'spin' ? 1.2 : 1.35; }
  }
  if (on && p.action === 'move' && an.f >= M.c && !(M.A.stationary && p.A.bl.fly)) {
    p.action = null; p.A.setMode('drib'); p.burstT = M.A.stationary ? 0 : .55;
  }
  if (M.A.stationary) {
    // 跑動、出手、傳球或失去控制時，剩下的連拍即作廢。鍵盤招式鍵
    // 可以按住，球鞋長按仍留給衝刺、試探步和背打。
    const free = ball.holder === p && isUser(p) && inp.mag < .3 && !p.buf && !p.queue &&
      !inp.b1Down && !inp.b2Down && !p.post && (!p.action || p.action === 'move');
    const held = !inp.b4Down && (keys.KeyI || keys.KeyQ);
    if (!free) M.repeat = 0;
    else if ((M.repeat || held) && !p.A.bl.fly && (on ? an.f >= M.A.to - 1 : !an.act)) {
      p.mv = p.action = null;
      doMove(p, 'cross', null, null, Math.max(0, M.repeat - 1));
      return;
    }
  }
  if (!on || ball.holder !== p) { if (p.action === 'move') p.action = null; p.mv = null; p.burstT = ball.holder === p && !M.A.stationary ? 0.55 : 0; if (ball.holder !== p && on) an.endAct(); }
}
// 後撤步：前腳急停頂住 → 往後跳開 → 落地就是蹲低準備投籃的姿勢
function stepBack(p, B) {
  p.moveOn = clamp(speedOf(p) * 0.045, 0.06, 0.2); p.moveDir = B.clone(); p.moveSpd = 0.3; p.moveFace = Math.atan2(B.x, B.z); p.moveBurst = 0; p.moveCD = 1; p.action = 'move'; p.actT = 0; p.sbk = { B: B.clone(), t: 0 }; biteCheck(p, 'stepback', B);
}
function updateStepBack(p, dt) {
  const K = p.sbk; K.t += dt; if (ball.holder !== p) { p.sbk = null; if (p.action === 'move') p.action = null; return; } const an = p.A.an, back = S.fc && p.pos.x * S.attack[p.team] < 2.0 ? 0.4 : 1.35;
  if (!K.A) { if (K.t < 0.06 || (p.moveOn > 0 && K.t < 0.22) || (p.A.bl.fly && K.t < 0.34)) return; p.moveOn = 0; const B = K.B, yaw = Math.atan2(B.x, B.z), c = db.by.sbk, mir = p.A.hand === 0; p.A.bl.soft = 0.2; K.A = an.play('sbk', { from: 0, to: 25, mir, key: 'set', tgt: { x: p.pos.x - B.x * back, z: p.pos.z - B.z * back, yaw }, gain: 1.3, rate: 1.2 }); K.A.maxWarp = 3; p.act = K.A; K.end = c.s + 19; return; }
  if (an.act !== K.A) { p.sbk = null; if (p.action === 'move') p.action = null; p.moveCD = 0.1; return; } if (an.f >= K.end && p.action === 'move') { p.action = null; p.openT = K.seen ? 0 : 1.0; p.moveCD = 0.1; p.A.setMode('drib'); }
}
// 防守者被晃到：輕則往假動作方向多滑一步、重則重心跑掉跌坐在地
import {readCut,cutStep} from './cut-read.js';
const BITE = { xover: 1, dbl: 1.05, cross: 0.95, behind: 0.9, spin: 1, hesi: 0.85, stepback: 0.65 };
function biteCheck(p, kind, fake) {
  const g = guardOf(p); if (!g || !g.A) return; const d = hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z); if (d > 2.3 || g.action === 'fall' || g.action === 'getup') return;
  const ch = 0.42 * p.handle / g.def * (BITE[kind] || 1) * (isUser(g) ? 0.7 : 1) * (p.lastMoveT > 0 && p.combo > 1 ? 1.2 : 1) * (isUser(g) ? 1 : 1 - 0.6 * scMove(scoutRead(p), kind)), r = Math.random(); scNote(p, 'mv', kind, 0.93);
  const read=readCut(g,p,fake,kind,r<ch,r/Math.max(.001,ch));
  if(read)g.A.an.cutRead=read;
  if(r<ch){
    if(kind==='stepback'){
      if(isUser(g))g.slowT=Math.max(g.slowT,.6);
      else{g.biteT=rand(.26,.4);g.biteDir=fake}
    }
  }
  else if(r>.965 && d<1.15 && canAct(g) && g.stealCD<=0 && !isUser(g)){
    // A read on a crossover gives the defender time to reach. It
    // cannot knock a ball out of a protected dribble on its own.
    g.action='steal';g.actT=0;g.stealCD=.9;
    g.stealHand=wrap(dirTo(g,ball.pos.x,ball.pos.z)-g.facing)>0?0:1;
    g.A.an.overlay('gst',{from:15,to:32,rate:1.35,bones:13,inT:.05,outT:.16,mir:g.stealHand===0});
    beginSwipe(g,p);
  }
}
// 跌坐在地 → 停一下 → 撐地站起來
function fallDown(g, yaw) {
  if (!g.A || downed(g)) return; const A = act(g, 'fall', 'fl1', { from: 2, tgt: yaw == null ? null : { yaw }, key: 'hit', gain: 1.2, rate: 1.1, on: k => { if (k === 'hit') sfx.board(0.3); } }); g.fallen = true; return A;
}
function updateFallen(g) { if (!g.fallen || g.action) return; if (g.A.an.act) return; g.fallen = false; act(g, 'getup', pick(['gu1', 'gu2']), { from: 1, rate: 1.3, end: () => { g.slowT = 0.3; } }); }

// ================= 犯規與罰球 =================
// NBA Rule 12B, Section V. The score strip shows the penalty when the
// next common defensive foul would award two free throws.
// 「最後兩分鐘第二次犯規就罰球」是照 12 分鐘一節訂的（最後六分之一）。每節 2、3 分鐘的時候照比例縮短，
// 不然整節都算最後兩分鐘，剛開打第二次打手就罰球了
const lastTwo=()=>S.clock<=Math.min(120,S.qlen/6);
function inPenalty(t){
  return S.teamFouls[t]>=(S.quarter>=5?3:4) ||
    lastTwo() && S.lateFouls[t]>0;
}
function callFoul(def,off,kind,nShots){
  if(S.phase!=='live')return;
  const t=def.team,offensive=kind==='charge',shot=kind==='shoot';
  const bonus=!offensive && inPenalty(t);
  sfx.whistle();
  S.fk??={};S.fk[kind]=(S.fk[kind]||0)+1;
  def.st.pf++;S.stats[t].pf++;def.dejT=1.6;
  faceEvent('foul',def,{kind,on:off,ft:shot||bonus});
  refSignal(kind);
  coachReact(t,pick(['cAngry','aWide','aBig','gReplay','gMadClap','aSky','dStop','gDrop']),.65);
  if(!offensive){
    S.teamFouls[t]++;
    if(lastTwo())S.lateFouls[t]++;
  }
  pbpFoul(def,kind,bonus && !shot);
  if(t===0)buzz(20);
  if(shot){
    if(ball.state==='shot')S.pendingFT={shooter:off,n:nShots};
    else{S.pendingFT=null;deadBall({ft:true,shooter:off,n:nShots},1.3)}
    return;
  }
  const spot=offensive?def:off;
  if(offensive){
    S.stats[t].tov++;def.st.tov++;
  }else if(bonus){
    deadBall({ft:true,shooter:off,n:2},1.3);
    return;
  }else{
    // A common foul in the backcourt starts a new possession clock.
    // In front the offense keeps the longer of its clock and 14.
    const rebound=kind==='loose' && ball.rimTouched && ball.missed;
    S.shotClock=!inFront(off.team,spot.pos.x)?24:rebound?14:Math.max(S.shotClock,14);
  }
  deadBall({team:1-t,kind:'side',x:clamp(spot.pos.x,-FT_X,FT_X),
    z:(spot.pos.z<0?-1:1)*(HZ+.45),keepClock:!offensive},offensive?1.4:1.3);
}
function violation(text,midcourt=false) { if (globalThis.CAL || globalThis.__viol != null) globalThis.__viol = text; sfx.whistle(); faceEvent('viol', ball.holder); pbpViolation(text); const t = S.poss; refSignal(/走步|兩次運球/.test(text) ? 'travel' : 'viol', { dir: S.attack[1 - t] }); coachReact(t, pick(['cHead', 'gPalm', 'gDrop', 'wFace', 'aTurn', 'gHead']), 0.7); if (t >= 0) S.stats[t].tov++; const bp = ball.holder ? ball.holder.pos : ball.pos; if (ball.holder) ball.holder.st.tov++; deadBall({ team: 1 - t, kind: 'side', x: midcourt?0:clamp(bp.x, -FT_X, FT_X), z: (bp.z < 0 ? -1 : 1) * (HZ + 0.45) }, 1.3); }
function startFT(shooter, n, keep) {
  S.phase = 'ft'; S.pendingFT = null; const team = shooter.team, s = S.attack[team]; S.ft = { shooter, n, k: 0, t: 0, stage: 'setup', team, keep: !!keep }; S.poss = team; if (!S.rb) { if (ball.holder) releaseBall(ball.holder, 'dead'); ball.state = 'dead'; ball.vel.set(0, 0, 0); } ball.shot = null; ftToRef();
  const laneZ = KEY_HALF + 0.42, spot = (u, z) => V3(s * (HX - u), 0, z), off = teams[team].filter(p => p !== shooter).sort((a, b) => b.role - a.role), def = teams[1 - team].slice().sort((a, b) => b.role - a.role);
  if(!keep){
    // Keep the designated rebounders in the right slots but give
    // each pair its nearer side, avoiding two unnecessary crossings.
    const pair=(group,depth)=>{
      const z=group[0].pos.z>group[1].pos.z?laneZ:-laneZ;
      group[0].ftSpot=spot(depth,z);
      group[1].ftSpot=spot(depth,-z);
    };
    pair(def,2.75);
    pair(off,3.75);
    def[2].ftSpot=spot(4.75,def[2].pos.z<0?-laneZ:laneZ);
  }else{ def[0].ftSpot = spot(9.5, 4); def[1].ftSpot = spot(9.5, -4); def[2].ftSpot = spot(10, 1); off[0].ftSpot = spot(9.8, -2.5); off[1].ftSpot = spot(9.8, 2.5); }
  def[3].ftSpot = spot(10.2, -3.2); def[4].ftSpot = spot(11.5, 2.4); off[2].ftSpot = spot(10.0, 4.6); off[3].ftSpot = spot(11.2, -4.4); shooter.ftSpot = V3(s * (FT_X - .45*shooter.scale), 0, 0);
  if (humans.length) { if (!isUser(shooter)) followBall(shooter, false, null); } else if (team === 0) ctrl = shooter; else ctrl = teams[0].slice().sort((a, b) => b.role - a.role)[0]; pbpFtStart(shooter, n);
}
// 罰球的球：先回到底線裁判手上，等大家站好，裁判彈地傳給罰球的人
// Track the official who actually receives the return. His grip, the
// flight origin and the broadcast camera must all use the same body.
function ftRef(){
  const lead=S.ft?.b?.r;
  return lead && rbFree(lead) ? lead : refs.find(r=>r.role===1 && rbFree(r));
}
function ftToRef() { if (!S.rb) rbStart({ ft: true }); if (S.rb) { S.ft.b = { rb: true, r:S.rb.r, from: ball.pos.clone(), t: 0, T: 0.75, has: false }; if (!ball.holder) ball.state = 'dead'; return; } S.ft.b = { from: ball.pos.clone(), t: 0, T: 0.75, has: false }; ball.state = 'dead'; ball.vel.set(0, 0, 0); }
// Show both palms to the official before the last bounce. Meet the
// return just in front of the chest, with room for the elbows to give.
function ftPocket(p){
  const c=chest(p),k=p.scale;
  c.x+=Math.sin(p.facing)*.11*k;
  c.y-=.09*k;
  c.z+=Math.cos(p.facing)*.11*k;
  return c;
}
function ftTargets(p,s,c){
  const b=S.ft.b,at=b.pocket,w=smooth(.04,.49,b.t/b.T);
  const hands=b.hands??=[{n:[]},{n:[]}];
  for(let h=0;h<2;h++){
    const t=hands[h],g=h?-1:1;
    t.x=at.x+g*c*.135;t.y=at.y-.046;t.z=at.z-g*s*.135;
    t.w=t.meet=w;t.hl=.022;
    p.A.palm(h,t.returnFrom??=new Float32Array(3));
    t.n[0]=.37*s-.86*g*c;t.n[1]=.35;t.n[2]=.37*c+.86*g*s;
  }
  return hands;
}
function ftBall(dt) {
  const b = S.ft.b, r = ftRef(); if (!b) return true; if (!r) { S.ft.b = null; return true; } if (b.rb) { if (S.rb && !rbTick(dt)) return false; b.rb = false; b.from.copy(ball.pos); if (S.rb) { b.has = true; b.r = S.rb.r; S.rb = null; } } ball.vel.set(0, 0, 0);
  if(b.to){
    // One timed floor contact. Each leg follows a parabola with
    // gravity, losing some forward speed on the hardwood.
    b.t=Math.min(b.T,b.t+dt);
    const t=b.t-b.floor,c=b.pocket;
    const u=(b.t-.12*Math.max(0,t))/(b.floor+.88*(b.T-b.floor));
    const y=BALL_R+t*((t<0?-b.down:b.up)-G*t*.5);
    ball.pos.set(lerp(b.from.x,c.x,u),y,lerp(b.from.z,c.z,u));
    // This dead ball is driven by the official. Pass its actual
    // velocity to the leather, floor contact and spatial sound too.
    const hit=t>=-1e-8,along=hit?.88:1;
    ball.vel.set(b.vx*along,(hit?b.up:-b.down)-G*t,b.vz*along);
    if(!b.bn && hit){
      b.bn=true;
      sfx.bounce(clamp(b.down/7,.1,.8),ball.pos,camera);
      ballSquash(b.down);
    }
    if(b.t<b.T)return false;
    ball.vel.set(0,0,0);
    sfx.catch(.52);S.ft.b=null;return true;
  }
  if (!b.has) { b.t += dt; const u = Math.min(1, b.t / b.T), c = chest(r); ball.pos.set(lerp(b.from.x, c.x, u), lerp(b.from.y, c.y, u) + Math.sin(u * Math.PI) * 0.9, lerp(b.from.z, c.z, u)); if (u >= 1) { b.r = r; b.has = true; r.A.take(ball.pos.x, ball.pos.y, ball.pos.z, 'hold'); } return false; }
  const q = r.A.bl; ball.pos.set(q.x, q.y, q.z); return 'ref';
}
// The official turns to the shooter, loads the ball with both hands
// and sends it towards the floor. Keep the final grip through skinning.
function ftToes(p,sign){
  const P=p.A.body.P;
  return Math.max(sign*P[BN.LToe*3],sign*P[BN.RToe*3]);
}
function ftGive(){
  const r=ftRef(),ft=S.ft,b=ft.b;
  if(!r || !b?.has || b.serve)return;
  const shooter=ft.shooter,a=r.A;
  const since=b.readyAt;
  b.readyAt=null;
  // The ball retriever and an incoming substitute can still be
  // crossing the lane. Keep the clock stopped and the ball with the
  // official while they take their places (NBA Rule 9, I.4–5).
  if(ft.t<12){
    for(const p of players){
      if(p===shooter || !p.onCourt || !p.ftSpot)continue;
      const m=p.ftSpot;
      if(Math.abs(m.x)>FT_X){
        if(hyp(p.pos.x-m.x,p.pos.z-m.z)>.46 || speedOf(p)>.68 ||
           Math.abs(p.pos.z)<KEY_HALF+.13)return;
      }else if(Math.abs(p.pos.x)>FT_X-.25 || distB(p,ft.team)<THREE_R+.29)return;
    }
  }
  // The shooter can be returning the previous miss. Give the last
  // step time to brake and square the shoulders before the bounce.
  const mark=shooter.ftSpot,sign=S.attack[ft.team];
  if(mark && ft.t<12 && (hyp(mark.x-shooter.pos.x,mark.z-shooter.pos.z)>.355 ||
     speedOf(shooter)>.39 || sign*Math.sin(shooter.facing)<.97 ||
     ftToes(shooter,sign)>FT_X-.108*shooter.scale))return;
  if(ft.t<12 && (r.sig || r.argue || r.A.an.pvS?.st || speedOf(r)>.95 ||
     Math.abs(wrap(dirTo(r,shooter.pos.x,shooter.pos.z)-r.facing))>.34))return;
  // Show a settled two-hand hold before the bounce. Nothing in this
  // interval is charged to the ten seconds available to the shooter.
  b.readyAt=since ?? ft.t;
  if(ft.t-b.readyAt<.10)return;
  shooter.A.an.absorb();shooter.emo=null;
  const clip='ps3',from=6,rel=evFrame(clip,'rel');
  // The player clip recovers into a defensive stance with its arms
  // raised. Blend it out as the official follows the bounce down.
  const motion=a.an.overlay(clip,{from,to:rel+1,max:.39,inT:.13,outT:.18,rate:(rel-from)/11,
    on(key){if(key==='rel')b.serve.pending=true}});
  motion.lobPoint=ftPocket(shooter);
  const serve=b.serve=motion.stroke=new PassStroke(r,shooter,'passB',-1,motion,from,0);
  serve.lineFeed=true;
  a.bl.m='path';a.bl.src='p';a.bl.ox=a.bl.oy=a.bl.oz=0;
  a.path=(dt,out)=>serve.carry(dt,out);
}
function ftServe(r,b,dt){
  const a=r.A,q=a.bl;
  ball.pos.set(q.x,q.y,q.z);
  const stroke=b.serve;
  if(!stroke)return a.carryReturn(dt);
  a.seatPass(q,dt,'pump');
  stroke.t=(stroke.t||0)+dt;
  if(!stroke.pending && stroke.t<.55 && a.an.ov===stroke.clip)return;
  b.from.copy(ball.pos);
  const c=b.pocket=ftPocket(S.ft.shooter);
  // Choose the launch speed so the floor impact lands on a visible
  // frame. Both arcs still follow gravity; no snapping in mid-flight.
  // Work backwards from the receiver's hands. The hardwood cannot
  // add vertical speed. Account for the lost bounce energy on release.
  const rise=.382,drop=q.y-BALL_R;
  b.up=(c.y-BALL_R)/rise+.5*G*rise;
  const impact=b.up/.84;
  const target=clamp(2*drop/(impact+Math.sqrt(Math.max(0,impact*impact-2*G*drop))),.176,.352);
  const frame=stroke.frame||dt,tail=stroke.toFrame||0;
  b.floor=frame>0 && frame<=.042 ?
    tail+Math.round((target-tail)/frame)*frame : target;
  b.T=b.floor+rise;
  b.down=drop/b.floor+.5*G*b.floor;
  const yaw=Math.atan2(c.x-q.x,c.z-q.z),speed=hyp(c.x-q.x,c.z-q.z)/(b.floor+.88*rise);
  a.drop(false,.03);a.path=null;
  stroke.angle=yaw;stroke.sent=true;stroke.age=0;
  b.vx=Math.sin(yaw)*speed;b.vz=Math.cos(yaw)*speed;
  ball.vel.set(b.vx,G*b.floor-b.down,b.vz);
  stroke.release(a,ball.vel);
  b.has=false;b.to=true;b.bn=false;b.t=0;
}
function ftHold(sh) { S.ft.gatherUntil=0; ball.state = 'held'; ball.holder = sh; sh.drib = false; sh.usedDrib = false; sh.A.take(ball.pos.x, ball.pos.y, ball.pos.z, 'hold'); }
// 罰球的人還沒走到罰球線就不給球（在後場被犯規要走半個球場；以前 4.5 秒一到就把球給他，人在中場就「罰球」，球飛過籃板）
function updateFT(dt) {
  const ft = S.ft; ft.t += dt; const sh = ft.shooter;
  if (ft.stage === 'setup') { const ready = players.every(p => !p.ftSpot || hyp(p.pos.x - p.ftSpot.x, p.pos.z - p.ftSpot.z) < (p === sh || Math.abs(p.ftSpot.z) < 3.4 && Math.abs(p.ftSpot.x) > FT_X ? 0.4 : 9)); const st = ftBall(dt), r = ftRef(), shOK = !sh.ftSpot || hyp(sh.pos.x - sh.ftSpot.x, sh.pos.z - sh.ftSpot.z) < 0.4; if (st === 'ref' && ((ready && ft.t > 1.2 && hyp(r.pos.x - S.attack[ft.team] * (HX - 0.75), r.pos.z - 0.7) < 0.7) || (ft.t > 4.5 && shOK) || ft.t > 16)) ftGive(); else if (st === true) { if (hyp(ball.pos.x - sh.pos.x, ball.pos.z - sh.pos.z) > 0.9) ball.pos.copy(chest(sh)); ftHold(sh); ft.stage = 'aim'; ft.t = ft.rt = 0; } }
  else if (ft.stage === 'aim') {
    const R0 = (FTR[sh.uid] || FTR[sigId(sh)]) || [0.9, null, 0.4], R = ft.k > 0 ? [Math.min(R0[0], 1.0), ft.k > 1 ? null : R0[1], R0[2] * 0.6] : R0, own = sh.A.an; // 每個人罰球前的習慣：拍幾下、做什麼小動作、停多久
    if (R[0] > 0 && ft.t > 0.35 && ft.t < 1.2 && !sh.drib && !sh.usedDrib && !sh.action) startDribble(sh, 1);
    if(sh.drib && ft.t>.35+R[0] && !sh.A.bl.fly){
      pickUp(sh);
      // Start the two-hand gather with the hand that took the last
      // bounce. It may still be below the hip when the routine ends.
      sh.A.gatherFreeThrow();
      // A long bounce can outlast the scripted pause. Let the other
      // palm settle before an automatic routine (never delay input).
      ft.gatherUntil=ft.t+.20;
    }
    if (!ft.rt && !sh.drib && !sh.action && !sh.A.bl.fly &&
        ft.t>=ft.gatherUntil && ft.t > 0.65 + R[0]) {
      ft.rt=ft.t;
      const clip=R[1] && db.by[R[1]];
      if(clip){
        own.overlay(R[1],{from:0,to:clip.l-1,inT:.14,outT:.16,mir:!!sh.lefty,bones:13});
        sh.A.bl.m='ritual';
        ft.rt+=(clip.l-4)/30;
      }
    }
    if (ft.t > 10 && !sh.action) { sfx.whistle(); pbpViolation('罰球'); S.stats[sh.team].fta++; sh.st.fta++; if (ft.k < ft.n - 1 || ft.keep) { releaseBall(sh, 'dead'); ft.stage = 'between'; ft.t = 0; } else { const s2 = S.attack[sh.team]; S.ft = null; deadBall({ team: 1 - sh.team, kind: 'side', x: s2 * FT_X, z: HZ + 0.45 }, 1.4); } return; }
    if (isUser(sh)) { if (inp.b1Down && !sh.action) ftShoot(sh); } else if (ft.rt && ft.t > ft.rt + R[2] && !sh.action && !sh.A.bl.fly) ftShoot(sh);
  } else if (ft.stage === 'flight') { const done = ft.made || (ball.state === 'shot' && ball.missed && ball.pos.y < 2.2) || ball.state === 'loose' || ball.pos.y < 0.5; if (done) { ft.stage = 'between'; ft.t = 0; } }
  // Start collecting the dead ball while the shooter is recovering.
  // The lead still waits for all five lane spots before the next feed.
  else if (ft.stage === 'between') { if (ft.t > .24 && !ft.b && !ft.got) {
    // No substitutions between early attempts of a three-shot foul.
    if(!ft.keep && ft.k===ft.n-2)autoSubs(sh);
    ft.got = true; ftToRef();
  } const st = ft.b ? ftBall(dt) : ft.got; if (st === 'ref' && ft.t > 1.7 && !sh.action) ftGive(); else if (st === true && ft.got && !sh.action) { ft.got = false; ft.k++; ft.made = false; if (hyp(ball.pos.x - sh.pos.x, ball.pos.z - sh.pos.z) > 0.9) ball.pos.copy(chest(sh)); ftHold(sh); ft.stage = 'aim'; ft.t = ft.rt = 0; } }
}
// 罰球習慣：[拍球幾秒, 小動作（frA 深呼吸、frB 拋一下、frC 比劃、frD 左右轉）, 停多久]
const FTR = { 3: [1.0, 'frB', 0.2], 11: [1.6, 'frA', 0.25], 7: [0.6, 'frC', 0.3], 23: [0, 'frA', 0.2], 34: [1.0, null, 0.6], 0: [0.6, 'frB', 0.15], 8: [1.6, null, 0.35], 15: [1.0, 'frD', 0.25], 20: [0, 'frC', 0.3], 42: [2.1, 'frA', 0.2], 101: [0.6, 'frD', 0.15], 105: [1.6, 'frC', 0.25], 109: [1.0, 'frB', 0.3], 121: [0, 'frB', 0.4], 133: [1.6, 'frA', 0.35], 102: [2.1, 'frD', 0.15], 110: [1.0, 'frA', 0.2], 114: [0.6, 'frB', 0.3], 125: [1.6, 'frD', 0.3], 150: [0, 'frA', 0.6],
  204: [1.0, 'frD', 0.2], 230: [0.6, 'frC', 0.2], 206: [1.6, 'frA', 0.3], 212: [1.0, 'frB', 0.35], 255: [0, 'frA', 0.5], 213: [0.6, null, 0.15], 217: [2.1, 'frC', 0.25], 224: [1.0, 'frA', 0.2], 231: [1.6, 'frB', 0.4], 244: [1.6, null, 0.45],
  302: [1.6, 'frD', 0.3], 322: [0, 'frB', 0.2], 316: [1.0, 'frA', 0.35], 332: [0.6, 'frA', 0.45], 345: [0, null, 0.8], 301: [2.1, 'frB', 0.1], 319: [1.0, 'frD', 0.45], 327: [1.6, 'frC', 0.2], 335: [2.1, 'frD', 0.3], 352: [0.6, 'frC', 0.4],
  412: [1.0, 'frB', 0.25], 477: [1.6, 'frA', 0.5], 433: [2.1, 'frC', 0.15], 440: [0, 'frD', 0.55], 499: [0.6, null, 0.5], 403: [1.6, 'frB', 0.1], 428: [1.0, 'frD', 0.35], 421: [2.1, 'frC', 0.25], 441: [0, 'frC', 0.45], 466: [1.0, 'frA', 0.3],
  505: [1.6, 'frD', 0.2], 511: [0, 'frB', 0.7], 525: [1.0, null, 0.4], 544: [0.6, 'frB', 0.35], 588: [1.0, 'frC', 0.55], 507: [2.1, 'frA', 0.1], 520: [1.6, 'frB', 0.25], 529: [0.6, 'frA', 0.5], 536: [0, 'frA', 0.4], 554: [2.1, null, 0.5] };
const FTS = [['ss1', -15, 8], ['ss2', -21, 8], ['ss3', -27, 16], ['ss4', -27, 8]];
function ftShoot(sh) {
  if (sh.A.bl.fly) return;
  if (sh.drib) pickUp(sh);
  const own = sig(sh, 'h'), J = own && jsOf(own);
  const [clip, az, from] = own ? [own, J.az, J.from[0]] : FTS[sh.num % 4];
  const mir = !!sh.lefty, yaw = dirTo(sh, basketX(sh.team), 0) - az * (mir ? -1 : 1) * D2R;
  sh.shotKind = 'ft';
  sh.released = false;
  // act() absorbs the current ritual into the incoming pose. Clearing
  // the overlay first would snap the arms back to the plain hold.
  const fromRitual=sh.A.bl.m==='ritual' && sh.A.bl.on;
  const A = act(sh, 'ftshoot', clip, {
    freeThrow: true, gripYaw: az * (mir ? -1 : 1) * D2R, mir, from, key: 'rel', tgt: { yaw }, gain: 1.6, rate: 1.1,
    on: k => { if (k === 'rel' && !sh.released) releaseFT(sh); },
    end: () => { sh.sh = null; }
  });
  // Pressing shoot can interrupt the wrist turn anywhere. Begin the
  // first lift sample at the two visible pads and the actual ball,
  // with the same travel limits as every later frame of the lift.
  if(fromRitual){
    A.ftEntry=.16;
    A.ftCentre=ball.pos.toArray(new Float32Array(3));
    sh.A.palm(mir?0:1,A.ftShootPad=new Float32Array(3));
    sh.A.palm(mir?1:0,A.ftGuide=new Float32Array(3));
  }
  // Both forefeet stay planted in the recorded shots. The generic
  // jump markers would add a second rise and a landing impact. Keep
  // the original knee drive, heel lift, release and meter clock.
  A.ev = { load: A.ev.load, rel: A.ev.rel };
  const rT = secTo(A, 'rel');
  sh.sh = { t: 0, T: rT, R: rT + LATE, up: null, win: 0.075 };
  if (isUser(sh)) setZone(sh.sh);
}
function releaseFT(sh) {
  const ft = S.ft; sh.released = true; followThrough(sh); if (!ft) return; let prob = 0.77 * sh.ft * (0.92 + 0.08 * sh.sta); const q = sh.sh;
  const user=isUser(sh) && !!q,held=user && q.up==null,mark=!user?null:held?timing({...q,up:q.R}):releaseReading(q);
  if(!user)prob+=(D().ai-1)*.5;
  const base=prob,odds=m=>m?.grade==='perfect'?1:clamp(base-(m?.grade==='bad'?.3:0),.05,.97);
  const u=Math.random(),rnd=[Math.random(),Math.random(),Math.random(),Math.random()],make=u<odds(mark),s=S.attack[sh.team];let i=0;
  releaseBall(sh,'shot');ball.rimTouched=false;ball.missed=false;ball.netV=2.4;
  ball.shot={team:sh.team,shooter:sh,three:false,t:0,tried:new Set(),kind:'ft',make};
  shootFlight(ball.pos,s,'ft',make,mark,false,()=>rnd[i++] ?? Math.random());
  if(held)ball.shot.late={p:sh,q,u,s,rnd,rvs:false,kind:'ft',t:q.t,prob:odds};
  S.stats[sh.team].fta++;sh.st.fta++;
  const last = ft.k >= ft.n - 1; if (last && !ft.keep) { S.phase = 'live'; S.ft = null; for (const p of players) p.ftSpot = null; sh.noGrabT = 0.8; } else { ft.stage = 'flight'; ft.t = 0; }
}

// ================= 更多腳步：假動作後跨步上籃、試探步、背框轉身切入、歐洲步、補籃、手遞手 =================
const toRim = p => V3(basketX(p.team) - p.pos.x, 0, -p.pos.z).normalize();
const stickTo = (p, B) => inp.mag > 0.4 ? (inp.x * B.x + inp.z * B.z) / inp.mag : 0;          // 搖桿往籃框推的程度（1＝正對籃框、−1＝往後拉）
const stickSide = (p, B) => inp.mag > 0.45 ? (inp.x * B.z - inp.z * B.x) / inp.mag : 0;       // 搖桿往左（＋）往右（−）的程度，以面向籃框為準
// 剛做完投籃假動作，往籃框推＋籃球：防守的人還在空中，從他旁邊跨一大步上籃
function stepThrough(p) {
  if (S.gameT - (p.fakeT || -9) > 1.5 || p.drib || ball.holder !== p) return false; const d = distB(p), B = toRim(p); if (d > 3.7) return false; if (isUser(p) ? stickTo(p, B) < 0.4 : !p.wantStep) return false; p.wantStep = false;
  if (d < 1.95) { cast(['stepth'], { pri: 3, ttl: 0.4, pr: 0.6, cd: 70 }); closeShot(p, true); return true; }
  // After a pump fake the player gets one step off his pivot. Use
  // the last plant of the original motion. The remaining distance to
  // the hoop belongs to the ball, not a stretched run-up.
  const reach=Math.min(d,(1.54+.18*smooth(2.2,3.1,d))*p.scale);
  const rim=V3(p.pos.x+B.x*reach,RIM_H,p.pos.z+B.z*reach);
  const g = nearestOpp(p)[0], ss = isUser(p) ? stickSide(p, B) : g ? -Math.sign((g.pos.x - p.pos.x) * B.z - (g.pos.z - p.pos.z) * B.x) * 0.5 : 0; let best = null;
  // From farther out favour the longer side step when its captured
  // foot spacing also fits. Mirror the hip and the release together.
  const longer=.55*smooth(2.65,3.12,d);
  for(const [n,from] of [['lu1',[32,37]],['lu2',[31,36]]]){
    const U={...LU[n],from};
    for(const mir of [false,true]){
      const P=pathPlan(p,n,mir,rim,U);
      const c=P.cost+(n==='lu2'?longer:0)+Math.max(0,P.sc-1.5)*9+
        ((mir?-1:1)*ss>0?.35:0)+rand(0,.15);
      if(!best || c<best.c)best={c,n,mir,U,P};
    }
  }
  if (!best || best.P.sc > 1.75) return false; const { n, mir, U, P } = best; p.reverse = false; p.released = false; p.shotKind = 'layup'; p.floater = false; p.sh = null; cast(['stepth'], { pri: 3, ttl: 0.4, pr: 0.6, cd: 70 });
  const A = act(p, 'layup', n, { mir, from: P.f, key: 'rel', tgt: { x: P.T.x, z: P.T.z, yaw: P.yaw }, gain: 1.3, scale: clamp(P.sc, .80, 1.10), rate: U.rate, hs: layHop(p, n, p.jmp, U.rate), on: k => { if (k === 'rel' && !p.released && !p.clutched && ball.holder === p) releaseShot(p); if (k === 'land') p.landT = 0.2; } });
  A.maxWarp=1.4;A.steer=1.6;A.leap=.65;
  p.clutched = false; A.to = Math.min(A.to, A.ev.land + 11); p.euro = null; tutEv('stepth'); finishMeter(p, A); notifyShot(p); return true;
}
// 試探步：還沒運球時，前腳往防守的人踩一步又收回來，看他退不退
function jabStep(p) {
  if (!canAct(p) || p.drib || p.usedDrib || ball.holder !== p || p.A.bl.fly || S.gameT - (p.jabT || -9) < 0.75) return false; const B = toRim(p), g = guardOf(p), yaw = Math.atan2(B.x, B.z); if (Math.abs(wrap(yaw - p.facing)) > 1.4) return false;
  p.jabT = S.gameT; act(p, 'jab', 'fJab', { from: 1, mir: !!p.lefty, rate: 1.25, gain: 1.3, tgt: { yaw }, key: 'top', hl: 0.09 }); cast(['jab'], { pri: 2, ttl: 0.3, pr: 0.3, cd: 90 }); tutEv('jab');
  if (g && g.A && canAct(g) && hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z) < 2.0) { const ch = clamp(0.5 * p.handle / g.def, 0.2, 0.75) * (p.jabs > 1 ? 0.6 : 1); if (Math.random() < ch) { if (isUser(g)) g.slowT = Math.max(g.slowT, 0.25); else { g.biteT = 0.22; g.biteDir = B.clone().multiplyScalar(0.62); } p.openT = Math.max(p.openT, 0.5); } } p.jabs = (p.jabs || 0) + 1; return true;
}
// 傳球假動作：照真的傳球起手，球送出去到一半又收回來（球沒離手）。盯著那條傳球路線的防守者可能跟著撲過去一步，露出空檔
function passFake(p, to) {
  if (!to || !canAct(p) || ball.holder !== p || p.A.bl.fly || p.post || S.gameT - (p.pfT || -9) < 0.55) return false;
  const pi = (p.num + 2) % 3, clip = 'pp' + (pi + 1), az = shortDeliveries[pi][2], yaw = p.facing + clamp(wrap(dirTo(p, to.pos.x, to.pos.z) - az * D2R - p.facing), -0.55, 0.55);
  if (p.drib) pickUp(p); p.pfT = S.gameT; p.pfN = S.gameT - (p.pfL || -9) < 6 ? (p.pfN || 0) + 1 : 1; p.pfL = S.gameT;
  act(p, 'pfake', clip, { from: 0, key: 'top', tgt: { yaw }, gain: 2.2, rate: 1.05 }); cast(['pfake'], { pri: 2, ttl: 0.3, pr: 0.3, cd: 90 });
  const lx = to.pos.x - p.pos.x, lz = to.pos.z - p.pos.z, ll = hyp(lx, lz) || 1, ux = lx / ll, uz = lz / ll; let bit = false;
  for (const q of opp(p)) {
    if (!q.A || !canAct(q) || q.biteT > 0 || downed(q)) continue; const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, d = hyp(dx, dz), along = dx * ux + dz * uz, px = along * ux - dx, pz = along * uz - dz, off = hyp(px, pz);
    const onBall = d < 2.1 && guardOf(p) === q, lane = !onBall && along > 0.8 && along < ll + 0.8 && off < 2.1 && (guardOf(to) === q || off < 1.3); if (!onBall && !lane || off < 0.25) continue;
    const ch = clamp(0.4 * (0.7 + 0.3 * p.pass) / clamp(q.def, 0.8, 1.4), 0.12, 0.6) * Math.pow(0.5, p.pfN - 1) * [1.2, 1, 0.8][S.diff] * (lane ? 0.8 : 1); if (Math.random() >= ch) continue; bit = true;
    if (isUser(q)) q.slowT = Math.max(q.slowT, 0.3); else { q.biteT = rand(0.24, 0.34); q.biteDir = V3(px / off, 0, pz / off).multiplyScalar(onBall ? 0.5 : 0.62); }
  }
  if (bit) { p.openT = Math.max(p.openT, 0.6); }
  return true;
}
// 背框單打時往籃框推＋籃球：靠一下、轉身切過去直接放進（或灌進）
function dropStep(p) { dreamShake(p); if (p.action !== 'move' && !p.queue) return false; p.buf = { k: 1, t: 1.15, up: true }; p.wantDrop = S.gameT; return true; }
// 上籃時搖桿往旁邊推＝歐洲步：先往反方向踩一大步，再跨回推的那一邊
function euroPick(p, rim, ux, uz) {
  if (!p.drib || distB(p) < 2.4 || inp.mag < 0.5) return null; const l = inp.x * uz - inp.z * ux, f = inp.x * ux + inp.z * uz; if (Math.abs(l) < 0.55 * inp.mag || f < -0.35) return null;
  const own = sig(p, 'lB'), n = own && db.by[own].j.bs === 'gl2' ? own : 'gl2', mir = l < 0, U = luOf(n), P = layPlan(p, n, mir, rim, U, nearestOpp(p)[1]); return { c: 0, n, mir, U, P, euro: true };
}
// 補籃：進攻方跳起來碰到沒進的球，不拿下來，直接用手掌點回籃框（玩家：跳起來之後再按一下籃球）
function tipIn(p) {
  const bx = basketX(p.team), d = hyp(ball.pos.x - bx, ball.pos.z); if (p.team !== ball.lastTeam || d > 1.25 || ball.pos.y < 2.55 || p.jy < 0.12 || S.phase !== 'live') return false;
  if (isUser(p) ? !(p.tipQ > 0) : Math.random() > 0.2 + 0.16 * p.reb * (S.shotClock < 3 ? 2 : 1)) return false;
  const cd = nearestOpp(p)[1], pr = clamp(0.44 + (p.reb - 1) * 0.16 + (p.jmp - 1) * 0.3 - (cd < 0.8 ? 0.12 : 0) - (d > 0.8 ? 0.1 : 0) + (isUser(p) ? 0.08 : 0), 0.2, 0.72), make = Math.random() < pr, tgt = V3(bx, RIM_H, 0), o = V3(ball.pos.x - bx, 0, ball.pos.z); if (o.length() < 0.05) o.set(-Math.sign(bx), 0, 0); o.normalize();
  if (make) { tgt.x += rand(-0.03, 0.03); tgt.z += rand(-0.03, 0.03); } else tgt.addScaledVector(o, Math.random() < 0.5 ? rand(0.25, 0.32) : -rand(0.33, 0.38));
  S.stats[p.team].oreb = (S.stats[p.team].oreb || 0) + 1; S.stats[p.team].reb++; p.st.reb++; S.stats[p.team].fga++; p.st.fga++; const s = S.attack[p.team]; ball.hRec = { team: p.team, num: p.num, dep: HX - p.pos.x * s, v: p.pos.z * s, three: false, made: false }; (S.shots = S.shots || []).push(ball.hRec);
  const from = ball.pos.clone(); ball.state = 'shot'; ball.holder = null; ball.pass = null; ball.lastTeam = p.team; ball.missed = false; ball.rimTouched = false; ball.netV = 2.4; ball.shot = { team: p.team, shooter: p, three: false, t: 0, tried: new Set(), kind: 'tip', make, cd, buzzer: S.clock < 1.2, glow: false }; ball.shotRec = null; ball.vel.copy(launch(from, tgt, clamp(0.24 + d * 0.16, 0.24, 0.45))); ball.prevY = ball.pos.y;
  if (S.shotClock < 14) S.shotClock = 14; p.noGrabT = 0.45; p.tipQ = 0; p.tipT = 0.16; sfx.catch(0.8); PB.shot = null; tutEv('tipin'); return true;
}
// 兩個隊友靠在一起：直接把球交到他手上，不用丟
const handOff = (p, to) => hyp(to.pos.x - p.pos.x, to.pos.z - p.pos.z) < 1.55 && !p.post && Math.abs(wrap(dirTo(p, to.pos.x, to.pos.z) - p.facing)) < 1.9;
// 電腦在外圍接到球、有人貼著：四成機會不急著下球，先三威脅站好
function triCatch(p) {
  p.jabs = 0; p.triT = 0;
  if (isUser(p) || !S.fc || p.pos.x * S.attack[p.team] < 0.5) return;
  const d = distB(p), cd = nearestOpp(p)[1];
  // 接到空檔傳球先站穩。沿用上次持球的移動目標，會在第一次讀防守前就自動下球。
  if (d > 4.5 && d < 8.6 && cd > 2.6 && speedOf(p) < 2 && !rimOpen(p)) {
    p.drive = {x:p.pos.x,z:p.pos.z};
    p.setCatch = p.catchT;
    p.decT = clamp(p.decT,.19,.27);
    return;
  }
  if (d > 4.8 && d < 9.2 && cd < 2.8 && S.shotClock > 7 && !(S.trans && S.trans.team === p.team) && Math.random() < 0.42) p.triT = rand(0.7, 1.4);
}

// ================= 死球時的球 =================
// 誰拿著就丟給裁判；沒人拿就近的人撿起來再丟；裁判拿到後走到發球點，遞給發球的人。球一路都有人經手，不會自己飛、也不會憑空換地方
const rbFree = r => r.A && !r.hidden;
const rbIn = () => Math.abs(ball.pos.x) < HX + 2.3 && Math.abs(ball.pos.z) < HZ + 1.5;   // 球還在搆得到的地方（沒飛進觀眾席、記錄台）
function rbStart(next) {
  S.rb = null; if (!next || next === 'end' || next.live || S.mode === 'three' || S.mode === 'dunk' || S.mode === 'practice' || S.mode === 'tutorial') return; let best = null;
  if (next.ft) {
    // The first dead ball can arrive before the tip crew rotates.
    // This explicit lead assignment supersedes that pending rotation.
    S.refTip=false;
    const tm = next.shooter ? next.shooter.team : S.ft ? S.ft.team : S.poss, fs = S.attack[tm] || 1; let bd = 1e9; for (const r of refs) { if (!rbFree(r) || r.role === 2) continue; const d = hyp(r.pos.x - fs * (HX - 0.75), r.pos.z - 0.7); if (d < bd) { bd = d; best = r; } } if (best && best.role !== 1) { for (const o of refs) if (o.role === 1) o.role = 0; best.role = 1; } S.refS = fs; } else { let bd = 1e9; for (const r of refs) { if (!rbFree(r)) continue; const d = hyp(r.pos.x - next.x, r.pos.z - next.z) + (r.sig ? 4 : 0) + (r.argue ? 6 : 0); if (d < bd) { bd = d; best = r; } } }
  if (best) S.rb = { r: best, st: ball.holder ? 'hold' : 'loose', t: 0, T: 0, n: 0, ft: !!next.ft, from: V3(), f: null };
}
const rbHolding = p => S.rb && S.rb.st === 'hold' && ball.holder === p && !p.action, rbFetching = p => S.rb && S.rb.st === 'loose' && S.rb.f === p && !p.action;
// 站著等（面向裁判）或走過去撿球；回傳 true＝這一格由這裡管
function rbMove(p) {
  if(rbHolding(p)){
    steer(p,0,0,dirTo(p,S.rb.r.pos.x,S.rb.r.pos.z));
    p.A.setMode('hold');
    const an=p.A.an;
    if(S.rb.ft){
      an.pvOn=true;
      pivotObstacles(p,an);
    }
    return true;
  }
  if (rbFetching(p)) { const B = ballAt(0.25, _rbv), d = hyp(B.x - p.pos.x, B.z - p.pos.z); if (d > 0.5) walkTo(p, B.x, B.z, d > 2.5 ? 4.2 : 3.0, dirTo(p, B.x, B.z), true); else steer(p, 0, 0, dirTo(p, B.x, B.z)); p.A.setMode('free'); return true; } return false;
}
const _rbv = V3();
function rbTake(p) { ball.state = 'held'; ball.holder = p; ball.lastTeam = p.team; ball.shot = null; ball.vel.set(0, 0, 0); p.drib = false; p.usedDrib = true; p.A.take(ball.pos.x, ball.pos.y, ball.pos.z, p.act && p.act.c.b != null ? 'act' : 'hold'); sfx.catch(0.4); S.rb.st = 'hold'; S.rb.t = 0.15; S.rb.f = null; }
// 把球丟給裁判：站著的傳球動作，出手那一格球才離手
// Return a missed free throw to the official with a planted chest
// pass. Read the release from the completed grip, after collision and
// arm solves, just like a pass during a possession.
function returnFreeThrow(h,R){
  const r=R.r,a=h.A,[clip,from,az,rate]=delivery.passC,trim=az*D2R;
  R.st='pass';R.t=0;R.h=h;
  if(h.drib)pickUp(h);
  function send(){
    if(S.rb!==R || R.st!=='pass' || ball.holder!==h)return;
    const to=chest(r);
    rbFly(to,8.2);
    const x=(to.x-R.from.x)/R.T,y=(to.y-R.from.y+4*R.arc)/R.T,z=(to.z-R.from.z)/R.T;
    a.path=null;
    stroke.angle=Math.atan2(x,z);stroke.sent=true;stroke.age=0;
    stroke.release(a,{x,y,z});
  }
  const tgt={yaw:dirTo(h,r.pos.x,r.pos.z)-trim};
  const motion=act(h,'pass',clip,{from,key:'rel',tgt,gain:1.8,rate:rate*.92,
    on:k=>{if(k==='rel')motion.deliver=send}});
  motion.to=motion.ev.rel+9;
  // Start the push with the grip at the end of the pivot. Otherwise
  // the pass clip can swing a palm through the ball in a single tick.
  motion.returnGrip=new Float32Array(6);
  for(let h=0;h<2;h++)a.palm(h,motion.returnGrip,h*3);
  motion.lobPoint=chest(r);
  const stroke=motion.stroke=new PassStroke(h,r,'passC',-1,motion,from,trim);
  motion.az=()=>{motion.lobPoint=chest(r);return stroke.aim()};
  a.bl.m='path';a.bl.src='p';a.bl.ox=a.bl.oy=a.bl.oz=0;
  a.path=(dt,q)=>stroke.carry(dt,q);
}
function rbToss(h) {
  // The whistle starts the return before the scoreboard switches
  // from dead ball to the free throw. Keep one stroke across the cut.
  if(S.rb.ft)return returnFreeThrow(h,S.rb);
  const R = S.rb, r = R.r, [clip, from, az, prt] = shortDeliveries[h.num % 3], yaw = () => dirTo(h, r.pos.x, r.pos.z) - az * D2R; R.st = 'pass'; R.t = 0; R.h = h; if (h.drib) pickUp(h);
  const A = act(h, 'pass', clip, { from, key: 'rel', tgt: { yaw: yaw() }, gain: 1.8, rate: prt * 0.92, on: k => { if (k === 'rel' && S.rb === R && ball.holder === h) rbFly(chest(r), 8.2); } }); A.az = yaw; A.to = A.ev.rel + 9;
}
function rbFly(to, spd) { const R = S.rb, h = ball.holder; if (h) { const b = h.A.bl; ball.pos.set(b.x, b.y, b.z); h.A.drop(); h.drib = h.usedDrib = false; h.noGrabT = 0.6; } ball.holder = null; ball.state = 'dead'; ball.vel.set(0, 0, 0); R.from.copy(ball.pos); R.st = 'air'; R.t = 0; R.T = clamp(R.from.distanceTo(to) / spd, 0.32, 1.0); R.arc = 0.10 + R.T * R.T * 0.9; }
// 接球的人：球快到的時候兩手伸出去迎
function rbHands(p, u, from=S.rb.from) { const A = p.A, c = chest(p), w = smooth(0.35, 0.8, u), dx = from.x - c.x, dz = from.z - c.z, l = hyp(dx, dz) || 1, sx = dz / l, sz = -dx / l, s = Math.sin(p.facing), k = Math.cos(p.facing), g = sx * k - sz * s > 0 ? 1 : -1; const one = q => ({ x: c.x + sx * q * BALL_R, y: c.y, z: c.z + sz * q * BALL_R, w, hl: 0.03, n: [-sx * q, 0.1, -sz * q] }); return [one(g), one(-g)]; }
// 每一格的進度。回傳 true＝球已經在裁判手上
function rbTick(dt) {
  const R = S.rb; if (!R) return false; const r = R.r, ib = S.phase === 'inbound' ? S.ib : null; R.t += dt; R.all = (R.all || 0) + dt; if (!rbFree(r)) { S.rb = null; return false; }
  if (R.st === 'hold') { const h = ball.holder; if (!h || downed(h)) { if (h) releaseBall(h, 'dead'); R.st = 'loose'; R.t = 0; return false; } const busy = r.sig || r.argue; if (R.t > 0.45 && !h.action && !h.A.an.act && !airborne(h) && (Math.abs(wrap(dirTo(h, r.pos.x, r.pos.z) - h.facing)) < 0.8 && !busy || R.t > 2.0)) rbToss(h); }
  else if (R.st === 'loose') {
    // Finish the actual pickup. A rolling free throw can still be
    // under the fingertips when the unclaimed-ball timeout expires.
    const taking=R.ft && R.f?.action==='pickup';
    if(!rbIn() || R.t>(taking?4.6:3.2))return rbLost(dt);
    if (R.f && R.f.action && R.f.action !== 'pickup' && (R.busy = (R.busy || 0) + dt) > 0.5) { R.f = null; R.busy = 0; }   // 去撿球的人正在做別的事（比手勢、慶祝…）：換別人去
    if (!R.f || downed(R.f)) { const B = ballAt(0.4, _rbv); let bd = 1e9; R.f = null; for (const p of players) { if (downed(p) || p.action === 'fall' || p.pairing) continue; const d = hyp(p.pos.x - B.x, p.pos.z - B.z) + (isUser(p) ? 0.8 : 0) + (p.action ? 3 : 0); if (d < bd) { bd = d; R.f = p; } } if (!R.f || bd > 8) return rbLost(dt); }
    const f = R.f, d = hyp(f.pos.x - ball.pos.x, f.pos.z - ball.pos.z); if (f.action === 'pickup' && f.act) { if (f.A.an.f >= f.act.ev.grab - 0.3) rbTake(f); } else if (!f.action && d < 0.85 && ball.pos.y > 0.55 && ball.pos.y < 1.8 && handsOn(f, R.nb = (R.nb || 0) + dt)) rbTake(f); else if (!f.action && d < 1.5 && ball.pos.y < 1.3 && R.t > 0.2) startPickup(f, true);
  } else if (R.st === 'pass') { if (ball.holder !== R.h || R.t > 1.6 || R.h.action !== 'pass') rbFly(chest(r), 8.2); }
  else if (R.st === 'air' || R.st === 'give') {
    const give = R.st === 'give', q = give ? ib && ib.thrower : r; if (!q) { S.rb = null; return false; } const u = Math.min(1, R.t / R.T), c = chest(q); ball.vel.set(0, 0, 0); ball.pos.set(lerp(R.from.x, c.x, u), lerp(R.from.y, c.y, u) + 4 * R.arc * u * (1 - u), lerp(R.from.z, c.z, u)); const H = rbHands(q, u); if (give) q.xreach = H; else { r.A.reach[0] = H[0]; r.A.reach[1] = H[1]; }
    if(R.ft && u<1){
      ball.vel.set((c.x-R.from.x)/R.T,(c.y-R.from.y+4*R.arc*(1-2*u))/R.T,
                   (c.z-R.from.z)/R.T);
    }
    if (u >= 1) { sfx.catch(0.45); if (give) { q.xreach = null; S.rb = null; ibTake(q); return false; } r.A.take(ball.pos.x, ball.pos.y, ball.pos.z, 'hold'); r.A.reach[0] = r.A.reach[1] = null; R.st = 'ref'; R.t = 0; }
  } else if (R.st === 'ref') {
    const b = r.A.bl; ball.vel.set(0, 0, 0); if (!b.on) r.A.take(ball.pos.x, ball.pos.y, ball.pos.z, 'hold'); ball.pos.set(b.x, b.y, b.z); if (ib && ib.step === 'ref') { const th = ib.thrower, a = hyp(th.pos.x - ib.spot.x, th.pos.z - ib.spot.z), d = hyp(th.pos.x - r.pos.x, th.pos.z - r.pos.z); if (R.t > 0.25 && !th.action && (a < 0.7 && d < 2.6 || a < 0.9 && d < 8 && ib.t > 1.5 || a < 1.8 && ib.t > 3.0 || ib.t > 4.2)) { const O = r.A.an.overlay('ps1', { from: 2, rate: 1.0, arms: true, inT: 0.12, outT: 0.25, to: evFrame('ps1', 'rel') + 6, on: k => { if (k === 'rel' && S.rb === R && R.st === 'ref') rbGive(th); } }); if (O) r.A.bl.m = 'ov'; R.t = -9; R.gv = 0.6; } if (R.gv != null && (R.gv -= dt) < 0) rbGive(th); } return true;
  } return false;
}
function rbGive(th) { const R = S.rb, r = R.r, b = r.A.bl; ball.pos.set(b.x, b.y, b.z); r.A.drop(); R.from.copy(ball.pos); R.st = 'give'; R.t = 0; R.T = clamp(ball.pos.distanceTo(chest(th)) / 6.5, 0.26, 0.8); R.arc = 0.05 + R.T * R.T * 0.6; }
// 球飛進觀眾席：鏡頭先帶到球員或教練的表情，切回來時裁判已經拿到球
function rbLost(dt) {
  const R = S.rb, r = R.r, done = () => { ball.vel.set(0, 0, 0); ball.state = 'dead'; ball.holder = null; const c = chest(r); ball.pos.copy(c); r.A.take(c.x, c.y, c.z, 'hold'); R.st = 'ref'; R.t = 0; return true; };
  if (CU.p) { R.cu = true; if (CU.t > 0.12) return done(); return false; } R.w = (R.w || 0) + dt; if (S.phase === 'dead') S.timer = Math.max(S.timer, 0.4); if (!R.ask) { R.ask = true; CU.q.length = 0; closeup(pick([coaches[S.poss < 0 ? 0 : 1 - S.poss], ...teams[S.poss < 0 ? 0 : 1 - S.poss]].filter(p => p && p.A)), 1.5, 0.25); } if (R.w > 1.6) return done(); return false;
}
// 發界外球時，遞球的裁判站在發球的人旁邊（同一條線外）
function rbSpot(r) { const R = S.rb; if (!R || R.r !== r || R.ft || S.phase !== 'inbound' && S.phase !== 'dead') return null; const n = S.phase === 'inbound' && S.ib ? S.ib.spot : S.next && S.next.x != null ? S.next : null; if (!n) return null; if (Math.abs(n.z) > HZ) { const s = Math.abs(n.x) > 1.5 ? -Math.sign(n.x) : r.pos.x < n.x ? -1 : 1; return [n.x + s * 1.35, n.z + Math.sign(n.z) * 0.05]; } const s = Math.abs(n.z) > 3 ? -Math.sign(n.z) : r.pos.z < n.z ? -1 : 1; return [n.x, n.z + s * 1.35]; }
// 節次開始、暫停回來：裁判本來就拿著球，走到發球點遞給球員
function rbReady(n, cut) { rbStart(n); const R = S.rb; if (!R) return false; const r = R.r; if (ball.holder) releaseBall(ball.holder, 'dead'); if (cut) { const q = Math.abs(n.z) > HZ ? [n.x - (Math.sign(n.x) || 1) * 1.35, n.z] : [n.x, n.z - (Math.sign(n.z) || 1) * 1.35]; r.A.an.place(q[0], q[1], Math.atan2(-q[0], -q[1])); r.pos.x = q[0]; r.pos.z = q[1]; r.facing = Math.atan2(-q[0], -q[1]); r.A.update(0.016); CAM.cut = true; S.refCut = true; const want = Math.abs(n.z) > HZ ? n.z < 0 ? 0 : 2 : 1, o = refs.find(q => q.role === want); if (o && o !== r) { o.role = r.role; r.role = want; } }   /* 遞球的裁判負責他站的那條線，遞完就在原地執法，不會橫越球場。裁判剛換位置：先算一次姿勢，球才會在他手上（鏡頭跟著球切過去，不會先停在中場再掃過來） */ const c = chest(r); ball.state = 'dead'; ball.holder = null; ball.vel.set(0, 0, 0); ball.pos.copy(c); if (r.sig) r.sig = null; if (r.amb) amb(r, null); r.A.take(c.x, c.y, c.z, 'hold'); R.st = 'ref'; R.t = 0; return true; }
// 罰完球改成發界外球：換成離發球點近的裁判接手（球已經在裁判手上就由他自己走過去）
function rbShift(n) { const R = S.rb; R.ft = false; if (R.st !== 'hold' && R.st !== 'loose') return; let bd = 1e9; for (const r of refs) { if (!rbFree(r)) continue; const d = hyp(r.pos.x - n.x, r.pos.z - n.z); if (d < bd) { bd = d; R.r = r; } } }


// ================= 出手與球物理 =================
// 從起跳動作開始到手舉到最高要多久。守籃下的人要算好這段時間，在球到最高點時剛好到；原本固定提早 0.26～0.40 秒，每次都是人家出手了他才離地
const blockLead = q => { const v = q.num % 3, c = db.by[['gb4', 'gb5', 'gb3'][v]].i; return (c.apex - [6, 4, 5][v]) / 30 / 1.14; };
function notifyShot(shooter) { const near = nearestOpp(shooter)[0]; if (S.phase === 'live' && (shooter.action === 'layup' || shooter.action === 'dunk' || shooter.shotKind === 'hook')) pbpShotUp(shooter);   // 跳投要等真的離地才報（可能是假動作），在 jumpShot 裡
  // 上籃或灌籃：起步時人還在三四公尺外，原本只通知他身邊 2.6 公尺內的防守者（而且只有離他最近的那個比較會跳，通常是被甩在身後的人），
  // 站在籃下的人就看著他放進去。找一個擋得到的人：比出手的人靠近籃框、離「他和籃框之間、框前 0.9 公尺」那一點最近（3.4 公尺內）、不是玩家操作的。
  // 這段時間他跑到那一點（defenseSpot 的 rimT），出手的人到的時候起跳封
  if (shooter.action === 'layup' || shooter.action === 'dunk') { const bx = basketX(shooter.team), A = shooter.act, rel = A ? A.ev.rel ? relLeft(A) : secTo(A, 'apex') : 0.5, sx = shooter.pos.x - bx, sz = shooter.pos.z, sl = hyp(sx, sz) || 1, mx = bx + sx / sl * Math.min(0.9, sl * 0.5), mz = sz / sl * Math.min(0.9, sl * 0.5); let rp = null, rd = 3.4;
    for (const q of opp(shooter)) { if (isUser(q) || !canAct(q) || downed(q) || (hyp(q.pos.x - bx, q.pos.z) > sl + 0.2 && sl > 1.6)) continue; const r = hyp(q.pos.x - mx, q.pos.z - mz); if (r < rd) { rd = r; rp = q; } }   // 出手的人已經在框下（接到就放）：不限「比他靠近籃框」，附近的人都算
    if (rp) { rp.rimT = rel + 0.25; rp.contestT = Math.max(0.03, rel - blockLead(rp) + (shooter.action === 'dunk' ? -0.05 : 0.02) + rand(-0.05, 0.10) * D().react); rp.contestOf = shooter; } }
  for (const q of opp(shooter)) { if (q.rimT > 0 && q.contestOf === shooter) continue; if (isUser(q)) continue; const d = hyp(q.pos.x - shooter.pos.x, q.pos.z - shooter.pos.z); if (d < 2.6) { const A = shooter.act, rel = !A ? 0.5 : A.ev.rel && !A.jumpShot ? relLeft(A) : secTo(A, A.ev.rel ? 'rel' : 'apex'); q.contestT = Math.max(0.03, shooter.action === 'shoot' && shooter.shotKind === 'jump' ? rel - 0.42 + rand(0.0, 0.16) * D().react : rel - blockLead(q) + rand(-0.03, 0.12) * D().react); q.contestOf = shooter; if (q === near && shooter.action === 'shoot') q.upAt = S.gameT + rand(0.09, 0.2) * (1 - 0.45 * lineD(q.team)) * D().react / clamp(q.def, 0.85, 1.3) * (1 - 0.5 * scHot(scoutRead(shooter), shooter.pos.x, shooter.pos.z, shooter.team)); } else if (q === near && d < 4.6 + 0.9 * lineD(q.team) && canAct(q)) { q.closeT = 0.9; q.contestT = 0.12; q.contestOf = shooter; if (shooter.action === 'shoot') q.upAt = S.gameT + 0.05; } /* 離比較遠：衝過去、手舉高 */ } }
function meterFlash(kind) { if (LINK.host && LINK.inSeat) { linkSend({ k: 'meter', v: kind }, LINK.inSeat); return; } S.meterHold = 0.55; if (kind === 'perfect') { sfx.perfect(); buzz(35); if (S.phase !== 'live' && S.phase !== 'ft') cast(['perfect'], { pri: 4, ttl: 0.2, pr: 0.45, cd: 6 }); } else buzz(12); const m = $('meter'); m.dataset.r = kind; m.classList.add('flash'); clearTimeout(meterFlash.t); meterFlash.t = setTimeout(() => m.classList.remove('flash'), 550); }
// 凍結亮條與計算放手誤差時使用同一個時間點。
function releaseReading(q){
  const mark=timing(q);
  setMeter(mark.fill);
  meterFlash(mark.grade);
  return mark;
}
// The hand is the only launch point. A blocked or deflected attempt can
// still change the outcome after release. Only a downward crossing scores.
function shootFlight(from,s,kind,make,mark,reverse=false,random=Math.random){
  const shot=ball.shot;
  shot.flight=newFlight();
  shot.mark=mark;shot.origin=from;
  const planned=planShot(from,s,kind,make,mark,random,reverse);
  if(planned)ball.vel.copy(planned);
  else {
    const target=V3(s*BASKET_X,RIM_H,0);
    if(!make)target.z+=from.z>0 ? .26 : -.26;
    ball.vel.copy(launch(from,target,kind==='jump' ? 1.5 : .52));
  }
  ball.prevY=from.y;
}
// 出手後手臂停在高處、手腕下壓，看著球到籃框才放下
// 出手後手舉著看球：手臂照片段裡「舉著、慢慢放鬆一點」的那一段播（不是完全定格），球碰到籃框或時間到就放下
function followThrough(p) { const A = p.A.an.act; if (!A || A.ev.rel == null) return; const f = A.ev.rel - A.c.s + 4, j = A.c.j, max = Math.min(j?.fh||1.25, .56+.095*Math.sin(p.A.an.handSeed||0)), to = Math.max(f + 2.4, Math.min(j && j.ft != null ? j.ft : f + 2.4, A.c.e - A.c.s - 2)); p.follow = { clip: A.name, mir: A.mir, at: A.ev.rel + 4, f, to, rate: clamp((to - f) / (30 * max), 0.05, 0.6), t: 0, O: null, max }; }
function updateFollow(p, dt) {
  const F = p.follow, an = p.A.an;
  if (!F.O) {
    if (an.act && an.f < F.at) return;
    if (an.ov || (p.action && !['shoot', 'ftshoot'].includes(p.action))) { p.follow = null; return; }
    // Only the shooting arm holds its finish at the line. The guide
    // arm falls away on the original clip's clock from shoulder to hand.
    const skip = an.act?.freeThrow ? (F.mir
      ? [BN.RShoulder, BN.RArm, BN.RForeArm, BN.RHand]
      : [BN.LShoulder, BN.LArm, BN.LForeArm, BN.LHand]) : undefined;
    F.O = an.overlay(F.clip, { from: F.f, to: F.to, rate: F.rate, mir: F.mir, arms: true, skip, inT: 0.1, outT: 0.23 });
    return;
  }
  F.t += dt; if (an.ov !== F.O) { p.follow = null; return; } if ((ball.state !== 'shot' && F.t > Math.min(0.3, F.max)) || (ball.missed && F.t > 0.45) || F.t > F.max || speedOf(p) > 1.4 || hyp(an.goal.vx, an.goal.vz) > 1.8 || (p.action && !['shoot', 'ftshoot'].includes(p.action))) { F.O.out = true; p.follow = null; }   // 一開始跑（搶籃板、回防）手就放下，不會舉著手邊走
}
// An accurate release inside normal range aims for a make. Contest,
// fatigue and motion already shaped the window. A real block can still
// interrupt the flight. The amber long-range zone retains a range limit.
function perfectProb(base,d){
  return d<=NORMAL_RANGE ? 1 : Math.max(base,.97*clamp(1-(d-NORMAL_RANGE)*.16,.05,1));
}
// 時機對命中率的影響。甜蜜點＝進（除非手真的碰到球）；沒對準時，有人防守掉得多、沒人防守掉得少
function gradedProb(kind, base, mark, q, d, w) {
  const g = mark.grade;
  if (g === 'perfect') return kind === 'jump' ? perfectProb(base, q.range ?? d) : 1;
  if (kind === 'jump') return g === 'good' ? base + .05 : base * .45;
  return g === 'good' ? base + .3 * (1 - base) : base * (1 - .05 - .3 * w);
}
// 球離手的那一刻手指還按著：先當成晚放把球投出去，接下來 0.12 秒內放開就照真正放開的時間重算，
// 用同一組亂數、從球現在的位置接著飛，看不出換過
function settleLate(shot) {
  const L = shot && shot.late; if (!L) return; shot.late = null;
  const q = L.q, p = L.p; if (q.up == null) q.up = q.R;
  const mark = releaseReading(q); p.timingErr = mark.err; p.shotGrade = mark.grade; if (mark.grade === 'perfect') { tutEv('perfect'); shot.glow = true; }
  if (ball.shot !== shot || ball.state !== 'shot' || ball.missed || ball.rimTouched) return;
  const make = L.u < L.prob(mark); if (ball.shotRec) { ball.shotRec.timing = mark.offset; ball.shotRec.p = +L.prob(mark).toFixed(2); ball.shotRec.make = make; }
  shot.mark = mark; if (make === shot.make) return;   // 結果一樣就讓球照原來的弧線飛
  shot.make = make; let i = 0; const from = V3(ball.pos.x, ball.pos.y, ball.pos.z), org = shot.origin, plan = planShot(from, L.s, L.kind, make, mark, () => L.rnd[i++] ?? Math.random(), L.rvs);
  if (plan) { ball.vel.copy(plan); shot.flight = newFlight(); shot.mark = mark; shot.origin = org; ball.prevY = from.y; }
}
// 灌籃途中，跳起來的防守者的手真的碰到球：看兩個人的力量，擋得住就是火鍋，擋不住照樣灌進去。沒碰到球就不可能灌不進
function dunkStop(p) {
  const dk = p.dunk, b = ball.pos; if (!dk || p.forceMake != null || !airborne(p) || S.phase !== 'live') return;
  for (const q of opp(p)) {
    if (!q.A || q.hidden || !airborne(q) || dk.tried?.has(q) || hyp(q.pos.x - b.x, q.pos.z - b.z) > 1.3) continue;
    const n = q.A.contactProbe ??= new Float32Array(3); if (Math.min(q.A.handContact(0, n, null, b), q.A.handContact(1, n, null, b)) > BALL_R + 0.02) continue;
    (dk.tried ??= new Set()).add(q);
    if (Math.random() < clamp(0.6 + 0.35 * (q.blk - 1) + 0.6 * (q.H - p.H) - 0.6 * (postering(p) - 0.55) + 0.1 * paintD(q.team), 0.15, 0.9)) { dk.mk = false; dk.blk = q; releaseShot(p); return; }
  }
}
function releaseShot(p) {
  if (p.outTo) { const q = p.outTo; p.outTo = null; if (canAct(q) && !downed(q)) { p.released = true; p.sh = null; setMeter(0); p.passTo = q; p.passSpd = 13; p.passKind = 'high'; if (isUser(p)) { scNote(p, 'act', 'p', .95); scNote(p, 'to', q.num, .94); } throwPass(p); return; } }   // 跳起來以後改傳球（switchKey）
  p.released = true; if (p.shotKind === 'jump') followThrough(p); const kind = p.shotKind, bx = basketX(p.team), s = S.attack[p.team], b = p.A.bl, from = V3(b.x, b.y, b.z), d = hyp(p.pos.x - bx, p.pos.z), three = kind === 'jump' && isThreeSpot(p.shotX ?? p.pos.x, p.shotZ ?? p.pos.z, p.team), [nd, cd] = contest(p), user = isUser(p), q = p.sh;
  let prob = shotProb(p, d, kind === 'hook' ? cd * 1.6 : cd, three, kind); p.shotGrade = null; p.timingErr = 0;
  let mark=null;const base=prob,w=kind==='jump' || kind==='dunk' ? 0 : finishPress(p);
  const timed=user && q && !q.tap && kind!=='dunk',held=timed && q.up==null;
  if(timed){
    mark=held ? timing({...q,up:q.R}) : releaseReading(q);
    if(!held){p.timingErr=mark.err;p.shotGrade=mark.grade;if(mark.grade==='perfect')tutEv('perfect')}
    prob=gradedProb(kind,base,mark,q,d,w);
  }else if(kind==='jump'){
    if(!(user && q))prob += (D().ai - 1) * 0.6 * (1 - openness(cd)) + rand(-0.03, 0.03);   // 難度主要影響有人防守的球；空檔不管哪個難度都該常進
  } else if (p.team === 1) prob += (D().ai - 1) * 0.4 * (kind==='layup' && !p.floater ? w : 1 - openness(cd));
  const fadeK = kind === 'jump' && p.fade ? cd < 1.4 ? 0.06 : -0.04 : 0; prob += fadeK;
  let fouled = false; const inside = kind === 'layup' || kind === 'dunk';   // 籃下衝撞、打手的機會比外線大得多
  if (nd && !p.fade && cd < (inside ? 1.1 : 0.85) && (airborne(nd) || nd.action === 'contest' || nd.action === 'steal' || nd.action === 'block')) { const fc = (inside ? 0.28 : 0.11) * (cd < 0.6 ? 1.3 : 1); if (Math.random() < fc) { fouled = true; prob -= 0.12; } }
  if(mark?.grade==='perfect')prob=gradedProb(kind,base,mark,q,d,w);
  const fixed = p.forceMake != null, top = kind === 'layup' ? 0.99 : 0.96, u = Math.random(), rnd = [Math.random(), Math.random(), Math.random(), Math.random()];
  prob = clamp(prob, 0.02, p.shotGrade === 'perfect' ? 1 : top);
  if (kind === 'dunk') prob = p.dunk && p.dunk.mk === false ? 0 : 1;   // 灌得到就進；只有防守者的手真的碰到球（dunkStop）才擋得下來
  let make = u < prob; if (kind === 'dunk') make = prob > 0; if (p.forceMake != null) { make = p.forceMake; p.forceMake = null; }
  if (user) { if (kind === 'jump') { scShot(p, p.shotX ?? p.pos.x, p.shotZ ?? p.pos.z, three); } if (p.fakes && S.gameT - (p.fakeT || -9) < 2) scNote(p, 'fk', 'r', 0.95); else scNote(p, 'fk', 'r', 0.93); }
  if (globalThis.CAL) calRelease(p, cd, prob, three, kind);
  if (globalThis.CAL && p.est && kind === 'jump') { globalThis.CAL.push({ ...p.est, cdR: cd, pr: prob }); p.est = null; }
  (window.__shots = window.__shots || []).push({ k: kind, d: +d.toFixed(1), cd: +cd.toFixed(1), p: +prob.toFixed(2), b: +base.toFixed(3), make, team: p.team, res: null, role: p.role, three, sc: +S.shotClock.toFixed(0), bk: S.co && S.co.used[p.team] || '', y: +from.y.toFixed(2), h: +hyp(from.x - bx, from.z).toFixed(2), c: p.act ? p.act.c.n : '' }); ball.shotRec = window.__shots[window.__shots.length - 1];
  if(mark)ball.shotRec.timing=mark.offset;
  S.stats[p.team].fga++; p.st.fga++; if (three) { S.stats[p.team].tpa++; p.st.tpa++; } ball.hRec = { team: p.team, num: p.num, dep: HX - p.pos.x * s, v: p.pos.z * s, three, made: false }; (S.shots = S.shots || []).push(ball.hRec);
  releaseBall(p, 'shot'); ball.rimTouched = false; ball.missed = false; ball.shot = { team: p.team, shooter: p, three, t: 0, tried: new Set(), kind, make, cd, lateRelease: S.clock < 1.2, buzzer: false, glow: user && p.shotGrade === 'perfect' }; for (const o of players) o.keyT = 0; p.noGrabT = 0.5; ball.netV = kind === 'dunk' ? 5 : 2.4;
  if (kind === 'dunk') {
    const toShooter=V3(from.x-bx,0,from.z);
    if(toShooter.length()<.05)toShooter.set(-s,0,0);
    toShooter.normalize();
    ball.pos.set(bx + clamp(from.x - bx, -0.1, 0.1), Math.max(from.y, RIM_H + (make ? 0.02 : 0.06)), clamp(from.z, -0.1, 0.1)); ball.vel.set((bx - ball.pos.x) * (make ? 8 : 3), make ? -7 : 2.4, -ball.pos.z * (make ? 8 : 3)); if (!make) ball.vel.addScaledVector(toShooter, 2.6); ball.prevY = ball.pos.y;
    heatNote(kind === 'jump' && d > 4.8 ? p : null, make, three);
    let blk=p.dunk?.blk || null;
    const short=!make && !blk && !!p.dunk?.load;
    if(short){
      // The wrist still drives down and into the hoop. Clip the front
      // iron, ricochet across the ring, clear the hand that is loading
      // the rim. Only the collision may turn the ball upwards.
      const side=(p.dunk.hand?1:-1)*(p.dunk.rev?-1:1);
      const cross=side*(p.dunk.two?.6:1.7);
      ball.pos.copy(from);
      ball.vel.set(-3.75*toShooter.x-cross*toShooter.z,-5.3,-3.75*toShooter.z+cross*toShooter.x);
      ball.prevY=from.y;
    }
    if(!make){
      ball.missed=true;
      if(!blk)for(const q of opp(p)){
        if(!airborne(q) || !q.A || hyp(q.pos.x-from.x,q.pos.z-from.z)>1.5)continue;
        const n=q.A.contactProbe??=new Float32Array(3);
        if(q.A.handContact(0,n,null,from)<=BALL_R+.0005 ||
           q.A.handContact(1,n,null,from)<=BALL_R+.0005){blk=q;break}
      }
    }
    if (blk) { const away = V3(from.x - bx, 0, from.z); if (away.length() < 0.05) away.copy(toShooter); away.normalize(); ball.pos.copy(from); ball.vel.set(away.x * rand(3, 5) + rand(-1.5, 1.5), rand(0.4, 2.2), away.z * rand(3, 5) + rand(-1.5, 1.5)); ball.prevY = ball.pos.y; ball.state = 'loose'; ball.lastTeam = blk.team; S.stats[blk.team].blk++; blk.st.blk++; if (ball.shotRec) ball.shotRec.res = 'blk'; pbpBlock(blk); sfx.block(blk.pos,camera); if (blk.team === 0) buzz(40); p.oopGo = false; S.shake = 0.3; }
    else { pbpDunk(p, make, p.oopGo); p.oopGo = false; if (make) { sfx.slam(1,ball.pos,camera); sfx.cheer(1); } else if(!short) { sfx.rim(1,ball.pos,camera); } stage.cheer(make ? 1 : 0.3); rimFlex[bx > 0 ? 1 : 0] = 0.5; S.slowmo = AUTO || !make || CIN.p===p ? 0 : 0.35; S.shake = 0.35; if (make) startHang(p); }
    // On contact a missed dunk still has forward momentum. Briefly
    // brace against the near rim and absorb it before letting go.
    if(short){p.dunk.brace=true;startHang(p)}
  } else if(ball.state==='shot'){
    const fk=kind==='layup' && p.floater?'floater':kind,rvs=!!p.act?.c.j?.rvs;let i=0;
    shootFlight(from,s,fk,make,mark,rvs,()=>rnd[i++] ?? Math.random());
    if(held)ball.shot.late={p,q,u,s,rnd,rvs,kind:fk,t:q.t,prob:fixed ? () => make ? 2 : -1 : m=>clamp(gradedProb(kind,base,m,q,d,w)+(m.grade==='perfect'?0:fadeK-(fouled?.12:0)),.02,m.grade==='perfect'?1:top)};
  }
  if (fouled) callFoul(nd, p, 'shoot', three ? 3 : 2);
}
const rimFlex=[0,0],looseContact=newFlight();
// A missed dunk can strike the far rim or glass and come back
// towards the fingers still curled around the near rail. Resolve the
// leather against those same pads after the initial push has ended.
function braceContact(player,d,b,v){
  const A=player.A,P=A.body.P;
  for(let h=0;h<2;h++){
    if(!d.two && h!==d.hand)continue;
    const i=h?39:27,x=b.x-P[i],y=b.y-P[i+1],z=b.z-P[i+2];
    if(x*x+y*y+z*z>.36*.36)continue;
    for(let n=0;n<2;n++){
      const r=A.handContact(h,_bb,null,b);
      if(r>=BALL_R || r<.001)break;
      const nx=_bb[0]/r,ny=_bb[1]/r,nz=_bb[2]/r;
      const depth=BALL_R+.0005-r;
      b.x+=nx*depth;b.y+=ny*depth;b.z+=nz*depth;
      const impulse=1.16*Math.min(0,v.x*nx+v.y*ny+v.z*nz);
      v.x-=nx*impulse;v.y-=ny*impulse;v.z-=nz*impulse;
    }
  }
}
function collideRims(){
  const p=ball.pos,v=ball.vel;
  if(Math.abs(p.x)<BASKET_X-1.3)return;
  const s=p.x<0?-1:1,cx=s*BASKET_X;
  const live=ball.state==='shot',shot=live && ball.shot;
  // Practice keeps the scored ball in play. Still resolve collisions
  // under the rim, but don't add them to a completed shot's history.
  const f=shot?.flight && !shot.finish ? shot.flight : looseContact;
  hoopImpact(p,v,s,f,shot?.kind==='dunk' && !ball.missed && v.y< -3);
  if(shot?.kind==='dunk' && ball.missed && Math.abs(p.y-RIM_H)<.28){
    const d=shot.shooter.dunk;
    if(d?.brace && d.g && !d.releasedGrip && d.t>.07)braceContact(shot.shooter,d,p,v);
  }
  if(f.rimSpeed){
    if(ball.rimT<=0){
      sfx.rim(clamp(f.rimSpeed/4,.2,1),p,camera);ball.rimT=.12;
      rimFlex[s>0?1:0]=Math.max(rimFlex[s>0?1:0],.16);
    }else if(ball.rimT<.08 && f.rimSpeed>.35){
      sfx.rim(clamp(f.rimSpeed/4,.2,1),p,camera,true);
    }
    ball.rimTouched=true;
    if(live && !shot?.flight)ball.missed=true;
  }
  if(f.boardSpeed && ball.boardT<=0){
    sfx.board(clamp(f.boardSpeed/5,.2,1),p,camera);ball.boardT=.12;
  }
  const dx=p.x-cx,near=dx*dx+p.z*p.z<RIM_R*RIM_R;
  // A rim touch is not a miss. Wait until the ball falls outside the
  // cylinder or rebounds away, keeping the camera on a rolling shot.
  if(shot?.flight && !shot.finish && !near && v.y<0 && (p.y<RIM_H-.03 ||
    (f.rims && dx*dx+p.z*p.z>.25 && dx*v.x+p.z*v.z>0)))ball.missed=true;
  if(near && p.y<RIM_H-.05 && p.y>RIM_H-.5){
    const nv=-(ball.netV||2.4),ratio=shot?.flight ? .5 : 1;
    if(v.y<nv)v.y+=(nv-v.y)*(ratio===1 ? .3 : 1-Math.sqrt(.7));
    const drag=ratio===1 ? .9 : Math.sqrt(.9);
    v.x=v.x*drag-dx*.15*ratio;v.z=v.z*drag-p.z*.15*ratio;
  }
}
// 沒人拿的球（進球後掉下來、被拍掉、滾在地上）碰到人會彈開，不會從身體裡穿過去。手臂不算（手是去拿球的）；正在撿球、搶籃板的人不算。身體是軟的：彈得不遠；死球（進球後、哨聲後）更不會亂滾
const _bb = [0, 0, 0], BSEG = [...LEGS_, ...TORSO_];
// A dunker bearing weight cannot get the upper arms out of the
// path of a falling ball. Include them until the hands have let go.
const HANG_SEG=[...BSEG,14,15,16,17];
function collideBodies() {
  const b = ball.pos; if (b.y > 2.95) return; const L = S.phase === 'practice' || S.phase === 'contest3' || S.phase === 'contestD' ? players : players.concat(refs);
  for (const p of L) { const A = p.A; if (!A || p.hidden) continue; const dx = b.x - p.pos.x, dz = b.z - p.pos.z; if (dx * dx + dz * dz > 1.7) continue; if (p.action === 'pickup' || p.action === 'rebound' || p.action === 'dive' || p.action === 'save' || p.action === 'steal' || p.action === 'block' || (p === ball.lastH && ball.freeT < 0.12 && !p.dunk?.g)) continue;
    _bb[0]=b.x; _bb[1]=b.y; _bb[2]=b.z;
    const hanging=p.dunk?.g && !p.dunk.releasedGrip;
    if(pushOut(A.S,A.body,_bb,hanging?BALL_R+.007:BALL_R,hanging?HANG_SEG:BSEG,false,hanging?3:2)<.003)continue;
    let nx = _bb[0] - b.x, ny = _bb[1] - b.y, nz = _bb[2] - b.z; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; b.set(_bb[0], _bb[1], _bb[2]);
    const ux = p.vel.x, uz = p.vel.z, vx = ball.vel.x - ux, vy = ball.vel.y, vz = ball.vel.z - uz, vn = vx * nx + vy * ny + vz * nz; if (vn >= 0) continue; const dead = ball.state === 'dead', j = -(dead ? 1.14 : 1.3) * vn, tf = dead ? 0.7 : 0.86; ball.vel.set(ux + (vx + j * nx) * tf, vy + j * ny, uz + (vz + j * nz) * tf); if (dead) { const m = hyp(ball.vel.x, ball.vel.z); if (m > 1.3) { ball.vel.x *= 1.3 / m; ball.vel.z *= 1.3 / m; } }   // 進球後掉下來的球被路過的人碰到只會慢慢彈開；原本會帶著那個人跑步的速度飛出去，發球的人要追七八公尺才撿得到
    // A ricochet changes the last touch, without transferring control.
    if(p.onCourt && ball.state==='loose' && ball.pass && S.phase==='live'){
      if(ball.pass.untouched && !touchInbound(p))return;
      ball.lastTeam=p.team;
    }
    if (vn < -2.2 && ball.rimT < -0.2) { sfx.bounce(clamp(-vn / 14, 0.05, 0.3),b,camera); ball.rimT = 0; } }
}
import {resolvePass,deflectPass} from './receive.js';
// A high wrist in the neighbourhood counts as a contest. To change the
// trajectory, one of the two actual hands has to cross the ball surface.
// Reuse the relative sweep used by lobs, including a fast first frame.
function touchShot(q,sh,last,dt){
  const p=ball.pos,P=q.A.body.P;
  const limit=(.51+15*dt)**2;
  if((p.x-P[27])**2+(p.y-P[28])**2+(p.z-P[29])**2>limit &&
     (p.x-P[39])**2+(p.y-P[40])**2+(p.z-P[41])**2>limit)return false;
  sh.tried.add(q);
  const watch=q.shotWatch??={};
  watch.track=watch.key===sh.tried && watch.time===last;
  watch.key=sh.tried;watch.time=sh.t;
  if(!last && sh.origin){
    const start=watch.start??=V3();
    if(tipLob(watch,q.A,start.copy(sh.origin))){
      p.copy(start);return true;
    }
  }
  return tipLob(watch,q.A,p);
}
function stepBall(dt) {
  ball.rimT -= dt; ball.boardT -= dt;
  if (ball.state === 'held') { ball.lastH = ball.holder; ball.freeT = 0; const b = ball.holder.A.bl; ball.pos.set(b.x, b.y, b.z); ball.vel.set(b.vx || 0, b.vy || 0, b.vz || 0); if (ball.holder.pathRel) { ball.holder.pathRel = false; if (!ball.holder.released) releaseShot(ball.holder); }
    if(ball.holder?.action==='dunk' && !ball.holder.released)dunkStop(ball.holder);
    if(ball.state!=='held')return;
    if(ball.swipes?.length && ball.holder)checkSwipes();
    return;
  }
  // The official's return already includes the floor contact in ftBall.
  if(ball.state==='dead' && S.phase==='ft' && (S.ft?.b?.to || S.ft?.b?.has))return;
  // During the wind-up the official can raise the ball above 1.75 m.
  // Gravity starts on release, not when it crosses that height.
  if(ball.state==='toss' && S.phase==='tipoff' && !S.tip.tossed)return;
  if (ball.state === 'toss' && ball.pos.y < 1.75 && ball.vel.y <= 0) { ball.vel.set(0, 0, 0); return; }
  // Practice and the contest retain the shot for judging. Once the
  // ball is through the hoop it can rebound off the swinging dunker.
  const madePilotDunk = ball.state==='shot' && ball.shot?.kind==='dunk' &&
    (S.phase==='practice' && S.pr.counted===ball.shot ||
     S.phase==='contestD' && S.cd.made) && ball.shot.shooter?.A?.body.c.build?.parts;
  ball.freeT = (ball.freeT || 0) + dt;
  const flight=ball.state==='shot' && ball.shot?.flight;
  let n=4,h=dt/n;
  let shirt;
  const incoming=ball.state==='pass' && !ball.pass?.lob && ball.pass?.to &&
    ball.pass.T-ball.pass.t<.17 ? ball.pass : null;
  const readers=ball.state==='pass' && ball.pass?.readers;
  const traffic=ball.state==='pass' && !ball.pass?.lob && !ball.pass?.hand &&
    (S.phase==='live' || S.phase==='inbound') ? ball.pass : null;
  const guide = ball.state === 'pass' && ball.pass?.lob && ball.pass.to;
  let lostGuide=false;
  if (guide && guide.dunk?.guiding) {
    // 指尖已開始承重，不再疊加一格自由飛行。保留真實速度供攔截與鬆球。
    const b = guide.A.bl;
    if (guide.oop && guide.act && b.on && guide.dunk.padContact) {
      ball.prevY = ball.pos.y;
      ball.vel.set(b.x - ball.pos.x, b.y - ball.pos.y, b.z - ball.pos.z).divideScalar(Math.max(dt, 1e-5));
      ball.pos.set(b.x, b.y, b.z);
      n = 0;
    } else {
      // The guide fingers can slip before the other palm has closed.
      // While the receiver is still rising, let the ball travel freely
      // and test the next real contact on this same lob. A loose-ball
      // pickup here used to strand the jumper in the catch clip.
      const rising=guide.oop && guide.act && b.on && guide.A.an.f<guide.act.ev.top;
      cancelLobGrip(guide);
      lostGuide=true;
      if(!rising)ball.state='loose';
    }
  }
  if(flight){
    flight.remainder+=dt;
    n=Math.floor(flight.remainder/SHOT_STEP+1e-9);
    h=SHOT_STEP;flight.remainder-=n*h;
  }
  let free = (madePilotDunk || ball.state === 'dead' || ball.state === 'loose') && (!S.rb || S.rb.st === 'loose') && !(S.pr && S.pr.ret);
  for (let i = 0; i < n; i++) {
    ball.prevY = ball.pos.y; ball.vel.y -= G * h; ball.pos.addScaledVector(ball.vel, h); collideRims(); if (free && !window.NOBB) collideBodies();
    if(ball.state==='toss' && S.phase==='tipoff' && tapToss())return;
    if(incoming && ball.state==='pass' && (!incoming.bounce || incoming.bounced))
      shirt=deflectPass(incoming,ball)||shirt;
    // A lane reader can trap the pass against their chest. Resolve
    // that collision before changing possession, or the holding pose
    // will eject the ball on the next step. A deflection alone is live.
    if(readers && ball.state==='pass')for(const q of readers){
      const w=q.lane;
      if(w?.ps!==ball.pass || !w.ok || w.tc<-.10 || w.tc>.10)continue;
      if((!w.ps.bounce || w.ps.bounced) && deflectPass(w,ball,q)){
        // The original closest approach only applies to the
        // unobstructed path. Allow one reach for the rebound.
        if(!w.hit){w.hit=true;w.tc=Math.max(.04,w.tc)}
        w.ps.deflected=true;
        w.ps.sampleAt=null;
        ball.lastTeam=q.team;
        if(S.phase==='inbound' && !touchInbound(q))return;
      }
    }
    // A defender can miss the read and still be in the way. Keep
    // the full catch window for a reaching player above. Check the
    // bodies of the others even if nobody attempted an interception.
    if(traffic && ball.state==='pass' && ball.pos.y<2.8){
      for(const q of players){
        if(q===traffic.from || q===traffic.to || !q.onCourt || q.hidden)continue;
        const dx=ball.pos.x-q.pos.x,dz=ball.pos.z-q.pos.z;
        if(dx*dx+dz*dz>1.2)continue;
        const w=q.lane;
        if(w?.ps===traffic && w.ok && w.tc>=-.10 && w.tc<=.10)continue;
        if(!deflectPass(traffic,ball,q))continue;
        if(S.phase==='inbound' && !touchInbound(q))return;
        traffic.deflected=true;
        traffic.carom=q;
        traffic.caromTime=S.gameT;
        // A glance off a shirt ends the read. The old intercept
        // time no longer advances once the pass is a loose ball.
        if(traffic.cut?.q.lane?.ps===traffic)traffic.cut.q.lane=null;
        traffic.cut=null;
        ball.lastTeam=q.team;
        ball.state='loose';
        free=true;
        sfx.poke(ball.pos,camera);
        break;
      }
    }
    const side=ball.pos.x<0?-1:1;
    if(through(ball.pos,ball.vel.y,ball.prevY,side)){
      if(flight && ball.shot && !ball.shot.finish){
        ball.shot.finish=shotFinish(flight);
        if(ball.shotRec && ball.shot && ball.shot.kind!=='ft')ball.shotRec.finish=ball.shot.finish;
      }
      // through() has verified a downward crossing inside this rim.
      // Live scoring clears the shot, practice and contests retain it.
      if(CIN.p && (S.phase==='live' || S.phase==='practice' && S.pr.counted!==ball.shot ||
         S.phase==='contestD' && S.cd.state==='air' && !S.cd.made))cineScored(ball.shot,side);
      // The last substeps of a slow frame can already reach the
      // dunker's head. React only after the downward crossing.
      if(ball.shot?.kind==='dunk' && ball.shot.shooter.dunk?.g)free=true;
      scored(side);
    }
    if (ball.pos.y < BALL_R) {
      ball.pos.y = BALL_R; if (ball.vel.y < -0.6) { sfx.bounce(clamp(-ball.vel.y / 6, 0.1, 0.8),ball.pos,camera); ballSquash(-ball.vel.y, 0); } ball.vel.y = -ball.vel.y * 0.76; ball.vel.x *= 0.88; ball.vel.z *= 0.88; if (Math.abs(ball.vel.y) < 0.4) ball.vel.y = 0; if (ball.state === 'shot') { ball.missed = true; ball.state = 'loose'; } if (ball.state === 'pass') { if (ball.pass && ball.pass.bounce && !ball.pass.bounced) ball.pass.bounced = true; else ball.state = 'loose'; }
      if ((S.phase==='live' || S.phase==='inbound' && S.ib?.step==='passed') &&
          (Math.abs(ball.pos.x)>=HX || Math.abs(ball.pos.z)>=HZ)){
        outOfBounds(ball.pos.x,ball.pos.z,ball.lastTeam);
        return;
      }
    }
    if (ball.pos.y <= BALL_R + 0.001) { const f = Math.max(0, 1 - (ball.state === 'dead' ? 2.4 : 0.7) * h); ball.vel.x *= f; ball.vel.z *= f; }
    if (Math.abs(ball.pos.z) > HZ + 1.9 && ball.pos.y < 1.0) { ball.pos.z = Math.sign(ball.pos.z) * (HZ + 1.9); ball.vel.z *= -0.4; } if (Math.abs(ball.pos.x) > 18.5) { ball.pos.x = Math.sign(ball.pos.x) * 18.5; ball.vel.x *= -0.4; } if (Math.abs(ball.pos.z) > 10.8) { ball.pos.z = Math.sign(ball.pos.z) * 10.8; ball.vel.z *= -0.4; }
  }
  // 球停在籃框後緣、靠著籃板不動（框和板之間比球窄，球會架在上面；真的比賽偶爾也有）：那個高度沒人搆得到，底下的人會一直跳、一直抓不到。
  // 停超過零點三秒就讓它往旁邊滾下來（往場內、往球偏的那一側，帶一點往上，剛好越過框緣掉在框外）
  if ((ball.state === 'loose' || ball.state === 'shot') && ball.pos.y > RIM_H + 0.04 && ball.pos.y < RIM_H + 0.45 && ball.vel.lengthSq() < 0.16 && Math.abs(Math.abs(ball.pos.x) - BASKET_X) < RIM_R + 0.16 && Math.abs(ball.pos.z) < RIM_R + 0.16) {
    ball.sitT = (ball.sitT || 0) + dt;
    if (ball.sitT > 0.3) { const sx = Math.sign(ball.pos.x), sz = Math.abs(ball.pos.z) > 0.02 ? Math.sign(ball.pos.z) : (Math.random() < 0.5 ? -1 : 1); ball.vel.set(-sx * rand(0.6, 0.9), rand(0.6, 0.9), sz * rand(1.0, 1.3)); ball.sitT = 0; ball.sitN = (ball.sitN || 0) + 1; }
  } else ball.sitT = 0;
  if(ball.state==='loose' && S.poss<0 && S.tip?.fold && ball.freeT<.31){
    const fold=S.tip.fold;
    for(let t=0;t<2;t++){
      const p=teams[t][4];
      if(p.tipped && airborne(p))fold[t]=p.A.followTip(ball.pos,fold[t],dt);
    }
  }
  if (ball.state==='shot' && ball.freeT<.21 && ball.shot && ball.shot.kind!=='dunk') {
    ball.shot.shooter?.A?.clearShot(ball.shot,ball.pos,dt);
  }
  if(ball.state==='shot' && ball.shot?.late){const L=ball.shot.late;L.t=L.p.sh===L.q ? L.q.t : L.t+dt;if(L.t>=L.q.R)settleLate(ball.shot)}
  if (ball.state === 'shot' && ball.shot && ball.shot.kind !== 'ft') {
    const sh=ball.shot,last=sh.t;
    sh.t+=dt;
    if(sh.kind!=='dunk' && !ball.missed && !ball.rimTouched){
      const bx=basketX(sh.team),glass=!!sh.flight?.boards;
      const protectedShot=(glass || ball.vel.y<0) && ball.pos.y>RIM_H &&
        hyp(ball.pos.x-bx,ball.pos.z)<1.6;
      if(protectedShot || (!glass && ball.vel.y>=0 && last<.45)){
        for(const q of opp(sh.shooter)){
          if(!q.A || q.hidden || !(airborne(q) || q.handsUp>.12 || q.action==='contest' || q.action==='block'))continue;
          if(!touchShot(q,sh,last,dt))continue;
          if(protectedShot){goaltend(sh,q);return}
          const away=V3(ball.pos.x-bx,0,ball.pos.z).normalize();
          ball.vel.set(away.x*rand(3,5)+rand(-2,2),rand(0,2.2),away.z*rand(3,5)+rand(-2,2));
          ball.state='loose';ball.missed=true;ball.lastTeam=q.team;
          S.stats[q.team].blk++;q.st.blk++;
          if(ball.shotRec)ball.shotRec.res='blk';
          pbpBlock(q);sfx.block(q.pos,camera);
          if(q.team===0)buzz(40);
          break;
        }
      }
    }
  }
  if (ball.state === 'pass') {
    const ps = ball.pass; ps.t += dt;
    if((ps.t<.17 && (ps.kind==='behind' || ps.kind==='shovel')) ||
       (ps.t<.045 && ps.kind==='passB' && ps.from.A.passFinish?.pushGrip))
      ps.from.A.clearDelivery(ball.pos,dt);
    // The live read nominates one defender. Retain the existing
    // throw-in contest before play resumes and the comparison mode.
    if(globalThis.OLDCUT || S.phase==='inbound'){
      for (const q of opp(ps.from)) { // 傳球路線旁的防守者：球快經過身邊時伸手去撈；撈到的那一刻才算抄截，沒撈到就是揮空
        const w = q.lane;
        if (w && w.ps === ps) {
          w.tc -= dt;
          // A lane read starts a reach. A missed reach must not steal a lob or a low bounce.
          if(w.tc<-.1){
            // A chest deflection can slow the pass enough to stay beside
            // the retreating hand. End the steal window on time, but let
            // the elbow yield until the pads have cleared the live ball.
            if(!ps.deflected || palmGap(q)>.163){q.lane=null;continue}
            w.ok=false;
          }
          if(laneGrip(q,w,dt)) {
            S.stats[q.team].stl++; q.st.stl++;
            S.stats[ps.from.team].tov++; ps.from.st.tov++;
            pbpSteal(q, true); sfx.oh(); giveBall(q, 'steal'); return;
          }
          if(ball.state!=='pass')return;
          continue;
        }
        if (ps.tried.has(q)) continue; const rx = ball.pos.x - q.pos.x, rz = ball.pos.z - q.pos.z, vx = ball.vel.x - q.vel.x, vz = ball.vel.z - q.vel.z, tc = clamp(-(rx * vx + rz * vz) / (vx * vx + vz * vz + 1e-3), 0, 9); if (tc > 0.24 || hyp(rx, rz) > 4) continue;
        const dc=hyp(rx+vx*tc,rz+vz*tc),y=ball.pos.y+ball.vel.y*tc-4.9*tc*tc;
        if(dc>.8 || y>q.reach+.1+q.jy)continue;
        ps.tried.add(q);
        if(tc===0 && dc>.6)continue;
        const ok=dc<.6 && Math.random()<.12*q.def/(ps.from.pass||1)*(q.team===1?D().steal:1);
        q.lane={ps,tc,ok};
        if(ok && !ps.lob)(ps.readers??=[]).push(q);
      }
    }else{
      for(const q of opp(ps.from)){
        const w=q.lane;
        if(w?.ps!==ps)continue;
        w.tc-=dt;
        if(w.tc<-.10){
          if(!ps.deflected || palmGap(q)>.163){q.lane=null;continue}
          w.ok=false;
          laneGrip(q,w,dt);
        }
      }
      if(runCut(ps,dt))return;
    }
    const t = ps.to;
    if (ps.lob && t.dunk?.guiding) {
      if (palmGap(t) <= .05) oopCatch(t);
      else if (t.dunk.lobAge >= .08 || t.A.fixU >= .5) {
        cancelLobGrip(t); ball.state = 'loose';
      }
      return;
    }
    if (ps.lob) {
      if (lobDefend(ps, ps.T - ps.t)) return;
      const left = ps.T - ps.t, H = airborne(t) ? oopSpot(t, _op) : null; if (H) { const pv = ps.hp; if (pv && left > 0.02 && left < 0.4) { const tl = Math.max(left, 0.05), ax = (H.x + (H.x - pv.x) / dt * left - ball.pos.x) / tl - ball.vel.x, ay = (Math.max(H.y + (H.y - pv.y) / dt * left * 0.6, ps.tgt.y - 0.22) - ball.pos.y + 4.9 * tl * tl) / tl - ball.vel.y, az = (H.z + (H.z - pv.z) / dt * left - ball.pos.z) / tl - ball.vel.z, l = Math.hypot(ax, ay, az), m = Math.min(1, 16 * dt / (l || 1)); ball.vel.x += ax * m; ball.vel.y += ay * m; ball.vel.z += az * m; } ps.hp = (ps.hp || V3()).copy(H); } else ps.hp = null;
      const d = H ? H.distanceTo(ball.pos) : airborne(t) ? topHand(t).distanceTo(ball.pos) : 9, l = ps.near ?? 9; ps.near = d;
      const grip = t.oop?.o;
      if (grip?.n && t.A.body.c.build?.hands) {
        // 空接片段的落點只用來預備接球。30 Hz 等到距離回升才接，球可能已穿過雙手。
        // 先張臂迎球，進入掌間再收攏。片段過了接球窗口就不能用手腕高度補判。
        if (H && d < 1.3) {
          t.oop.spread = (1 - smooth(.34, 1.3, d)) * (.55 + .45 * smooth(.10, .23, d));
          // The guide pose already opened the shoulders this tick.
          // Applying the spread twice on a fingertip slip can pull
          // the reaching wrist past the ball by another 10 cm.
          if(!lostGuide)t.A.openLob(grip, t.oop.spread);
          // At 30 Hz the ball can reach the rim on the very next
          // sample. Start closing on the last approach step, still
          // requiring real contact between skin and ball.
          const closing=d<.07 || d>l || left<=dt;
          if(d<.34 && ball.pos.y>ps.tgt.y-.38 && t.A.catchLob(ball.pos,dt,grip,closing)){
            // A fingertip brush on the way up is not yet a loaded
            // catch. Keep the incoming arc until the palm closes.
            const gap=palmGap(t);
            if(gap>.113 && left>dt && d<l)return;
            startLobGrip(t);
            if(gap<=.05)oopCatch(t);
            return;
          }
          // Only a supported palm can convert the live pass to a
          // dunk. Closest approach to a clip marker is not a catch.
        }
      } else if (d < (H ? .34 : .46) && (d < (H ? .07 : .17) || d > l) && (!H || ball.pos.y > ps.tgt.y - .38)) {
        oopCatch(t); return;
      }
    } else { // 接球：球真的飛到手上那一刻才算接到（不會隔空吸過去）；接球的人臨時變向時，球在飛行途中微調落點，修正量小到看不出來
      const c = chest(t), near = c.distanceTo(ball.pos), left = ps.T - ps.t; if (!ps.lob && ps.kind !== 'outlet' && ps.kind !== 'shovel' && ps.kind !== 'high' && !globalThis.NORP && runPocket(_rp, t, t.pos.x, t.pos.z, ps.o || (ps.o = { x: ball.pos.x, z: ball.pos.z }))) { c.x = lerp(c.x, _rp.x, _rp.w); c.z = lerp(c.z, _rp.z, _rp.w); } if (!shirt && !ps.deflected && left > 0.05 && (!ps.bounce || ps.bounced)) { let ax = (c.x + t.vel.x * left * 0.92 - ball.pos.x) / left - ball.vel.x, az = (c.z + t.vel.z * left * 0.92 - ball.pos.z) / left - ball.vel.z; const l = hyp(ax, az), m = Math.min(1, 9 * dt / (l || 1)); ball.vel.x += ax * m; ball.vel.z += az * m; }
      if(!ps.bounce || ps.bounced){
        // An inbound becomes live on the same palm contact as a pass
        // in traffic. A near miss at the chest cannot award possession.
        if((shirt || near<1.35) && resolvePass(ps,ball,dt,shirt)){
          giveBall(t,'pass');return;
        }
        // Both palms are around the ball and nobody else has touched it.
        // Fingers close over those last few centimetres, and a ball that
        // brushes his own shirt is trapped against the chest.
        if(S.phase==='live' && left<.05 && left>-.16 && !ps.carom && !downed(t) &&
           palmGap(t)<(speedOf(t)>2.6 && (ps.kind==='passB' || ps.kind==='lead') ? .085 : .05) && !globalThis.NOTRAP){
          giveBall(t,'pass');return;
        }
        if(S.phase==='inbound' && near<1.35 &&
           (shirt || t.A.handContact(0,_th[0],null,ball.pos)<=BALL_R ||
            t.A.handContact(1,_th[1],null,ball.pos)<=BALL_R)){
          if(!touchInbound(t))return;
        }
        if(ps.t>ps.T)for(const o of teams[ps.from.team]){
          if(o!==t && o!==ps.from && chest(o).distanceTo(ball.pos)<.6 && palmGap(o)<.05){
            giveBall(o,'pass');return;
          }
        }
      }
    }
    if (ps.t > ps.T + 0.45 || flownBy(ps)) ball.state = 'loose';
  }
  if(ball.state==='loose' && S.phase==='inbound' && S.ib?.step==='passed' && ball.pass){
    // A rolling pass is available for pickup immediately. Do not start
    // a stopped clock just because the ball has bounced on the court.
    ball.pass.untouched=S.ib;
    S.ib=null;
    S.phase='live';
  }
  if (ball.state === 'loose' || ball.state === 'shot') tryGrab(dt);
}
const _rp = { x: 0, z: 0, w: 0 };
const chest = p => p.A ? V3(p.A.body.P[BN.UpperChest * 3] + Math.sin(p.facing) * 0.28, p.A.body.P[BN.UpperChest * 3 + 1] - 0.12, p.A.body.P[BN.UpperChest * 3 + 2] + Math.cos(p.facing) * 0.28) : V3(p.pos.x, 1.3 * p.scale, p.pos.z);
const _th = [new Float32Array(3), new Float32Array(3)];
const palmGap = p => { p.A.palm(0, _th[0]); p.A.palm(1, _th[1]); return Math.min(hyp(_th[0][0] - ball.pos.x, _th[0][1] - ball.pos.y, _th[0][2] - ball.pos.z), hyp(_th[1][0] - ball.pos.x, _th[1][1] - ball.pos.y, _th[1][2] - ball.pos.z)) - BALL_R; };   // 最近的手掌離球面多遠
const _op = V3();
function topHand(p) { p.A.palm(0, _th[0]); p.A.palm(1, _th[1]); const h = _th[0][1] > _th[1][1] ? _th[0] : _th[1]; return V3(h[0], h[1] + 0.06, h[2]); }
// 抓球：搶籃板動作在「抓到」那一格前後一格半由手掌真的碰到球決定（最晚到那一格之後）；其餘情況手搆得到就抓
// 死球時去撿球的人（發底線球的、撿給裁判的）：球還在彈就先伸手，手碰到才算拿到。等太久（wait 秒）才照原本的距離判定，免得卡住
const handsOn = (p, wait) => palmGap(p) < 0.10 || wait > 1.2;
const fetching = p => !ball.holder && (S.phase === 'inbound' && S.ib && S.ib.step === 'fetch' && S.ib.thrower === p || !!(S.rb && S.rb.st === 'loose' && S.rb.f === p));
// Reading the lane gets an arm into the path, not possession. Check
// the actual finger pads. A late reach can brush the leather without
// teleporting the ball to the defender's chest on the next step.
function laneGrip(q,w,dt){
  const a=q.A,dist=palmGap(q);
  // At a low rate the pass can advance over 35 cm between samples.
  // Include the same reachable distance as the offering palm solver.
  // A larger broad phase does not by itself award a steal.
  if(dist>.163)return false;
  if(!a.body.c.build?.parts || !(dt>0))return w.ok && dist<.05;
  const p=a.contactProbe??=new Float32Array(3);
  const l=a.handContact(0,p,null,ball.pos),r=a.handContact(1,p,null,ball.pos);
  const h=+(r<l);
  if(w.ok && dist<.05+Math.min(.113,.018+2.7*dt) && a.seatPass(ball.pos,dt,'offer',h)){
    a.seatPass(ball.pos,dt,'brush',h^1);
    if(a.clearLayupHand(h^1,p,ball.pos,null,dt))a.body.skin();
    return true;
  }
  if(S.phase==='inbound' && Math.min(l,r)<=BALL_R && !touchInbound(q))return false;
  if(Math.min(l,r)<BALL_R-.006){
    a.seatPass(ball.pos,dt,'brush');
    // No secure grip yet. A brushing finger can still yield outside
    // the catch radius, even when the next frame may be a steal.
    if(a.handContact(h,p,null,ball.pos)<BALL_R-.009 &&
        a.clearLayupHand(h,p,ball.pos))a.body.skin();
  }
  return false;
}
function floorPickup(){
  return S.phase==='live' && ball.state==='loose' && ball.pos.y<.5 &&
    !ball.missed && !(S.poss<0 && S.tip?.res) && !ball.pass?.deflected && !ball.pass?.untouched;
}
// A brush on the way down is not a pickup. Keep the displayed
// elbow response through the next reach, even before the grab cue.
function floorBrush(a,A,h=-1){
  const q=a.contactProbe??=new Float32Array(3);
  let moved=false;
  for(let i=0;i<2;i++){
    if(i===h)continue;
    if(a.handContact(i,q,null,ball.pos)<BALL_R-.009 &&
        a.clearLayupHand(i,q,ball.pos))moved=true;
    if(A.floorHands)a.palm(i,A.floorHands,3*i);
  }
  if(moved)a.body.skin();
}
function tryGrab(dt) {
  if (S.phase === 'ft' || S.pendingFT) return; if (ball.state === 'shot' && !(ball.missed && ball.vel.y < 0) && ball.pos.y > 2.0) return; if (S.phase !== 'live' && S.phase !== 'tipoff') return;
  if (ball.state === 'shot') { const bx = Math.sign(ball.pos.x) * BASKET_X; if (hyp(ball.pos.x - bx, ball.pos.z) < 0.5 && ball.pos.y > RIM_H - 0.15) return; }
  const board=ball.state==='shot' || ball.missed;
  const tap=S.poss<0 && S.tip?.res && ball.state==='loose';
  const spill=ball.state==='loose' && (ball.pass?.deflected || ball.pass?.untouched) && !board && !tap;
  const rolling=floorPickup();
  // A tipped pass remains next to the reaching hand even when the
  // deflector cannot grab it again yet. Let the fingers give while
  // the ball is live, without awarding the loose ball a second time.
  const brushed=spill && (ball.pass.carom || ball.poke?.pass && ball.poke.defender);
  if(brushed && brushed.A && !brushed.hidden)laneGrip(brushed,ball.pass,dt);
  // A faster display must not require the ball to get inside the
  // palm before it can be caught. seatPass verifies the actual contact.
  const reach=S.phase!=='live' ? 0 : tap ? .185 : board ? Math.min(.113,8.5*dt)+.05 : 0;
  let best = null, bd = 1e9;
  for (const p of players) {
    if (p.noGrabT > 0 || !p.A || offCourt(p) || ['shoot', 'layup', 'dunk', 'hang', 'pass', 'fall'].includes(p.action)) continue; const d = hyp(p.pos.x - ball.pos.x, p.pos.z - ball.pos.z); if (d > 1.25) continue;
    if(p.action==='dunkcatch' && airborne(p))continue;
    const grab=p.action==='rebound' || p.action==='pickup' || p.action==='dive' || p.action==='save';
    const A=p.act,hot=grab && A && Math.abs(A.ev.grab-p.A.an.f)<1.6;
    // palmGap also samples both palm positions. Reuse that pose for
    // the high hand, instead of transforming both palms three times.
    const gap=palmGap(p),h=_th[0][1]>_th[1][1]?_th[0]:_th[1];
    const dh=Math.min(hyp(h[0]-ball.pos.x,h[1]+.06-ball.pos.y,h[2]-ball.pos.z),
      gap+BALL_R+.03,grab && A && A.c.i.off!=null ? 9 : chest(p).distanceTo(ball.pos));
    if(grab){
      const limit=p.action==='pickup' && !airborne(p) ? Math.max(.09,reach) : .09;
      // A dropped pass may bounce back into the hand just before the
      // authored pickup. Accept early contact only inside the pocket,
      // and let a grazing finger yield until a hand can close.
      const scoop=(spill || rolling) && p.action==='pickup' && A && !airborne(p);
      // A 30 Hz tick can step across the last contact frame while
      // the hand is still descending. Keep tracking for the bottom
      // of the bend. These candidates must meet the pads below.
      const late=rolling && scoop &&
        p.A.an.f>=A.ev.grab && p.A.an.f<=A.ev.grab+3.6 && gap<.05+Math.min(.113,8.5*dt);
      const near=scoop && gap<.061 && A.ev.grab-p.A.an.f<3.3 && p.A.an.f<=A.ev.grab;
      if(!late && ((!hot && !near) || dh>=.42 || !(gap<limit || p.A.an.f>A.ev.grab+.9))){
        if(scoop && gap<.15 && p.A.body.c.build?.parts){
          p.A.seatPass(ball.pos,dt,'brush');
          if(rolling)floorBrush(p.A,A);
        }
        continue;
      }
    }else if(airborne(p)){
      if(dh>=.30)continue;
    }else{
      if(d<.38){
        if(S.gameT-(p.nearBT??-9)>.3)p.nearB0=S.gameT;
        p.nearBT=S.gameT;
      }
      const close=!p.action && reach ? gap<reach : gap<.10 || d<.38 && S.gameT-p.nearB0>.12;
      if(!close || ball.pos.y<=.55 || ball.pos.y>=p.reach+.05 || d>=.8 || hyp(ball.vel.x,ball.vel.z)>=9)continue;
    }
    const sc = dh - p.reb * 0.15 + rand(0, 0.1) - (p.boxing ? 0.08 : 0) + (p.boxedT > 0 ? 0.1 : 0) - (grab ? 0.25 : 0) + ((ball.state === 'shot' || ball.missed) && p.team === ball.lastTeam ? 0.14 - 0.12 * (clubAI(p.team).glass || 0) + 0.09 * Math.max(0, paintD(1 - p.team)) : 0); if (sc < bd) { bd = sc; best = p; }
  }
  if (!best) return;
  if (carryOut(best)) { if (best.team === ball.lastTeam) batBack(best); return; }   // 手碰到了，可是人煞不住會踩出去：自己隊的撥回場內，對手的就讓它出界
  if ((ball.state === 'shot' || ball.missed) && best.boxedT > 0 && airborne(best)) { const bx = players.find(q => q.team !== best.team && q.boxing && hyp(q.pos.x - best.pos.x, q.pos.z - best.pos.z) < 0.7 && hyp(q.pos.x - ball.pos.x, q.pos.z - ball.pos.z) < hyp(best.pos.x - ball.pos.x, best.pos.z - ball.pos.z)); if (bx && Math.random() < 0.35) { ball.state = 'loose'; callFoul(best, bx, 'loose'); return; } }
  if (best.action === 'rebound' && (ball.state === 'shot' || ball.missed) && tipIn(best)) return;
  const floor=rolling && best.action==='pickup';
  if(S.phase==='live' && (tap || board || spill || floor) && (!best.action || best.action==='pickup') &&
     !airborne(best) && best.A.body.c.build?.parts && dt>0){
    // The broad phase also accepts a ball near the chest. On an
    // unassisted standing rebound, complete an actual hand contact
    // before switching from free flight to the holding pose.
    const a=best.A,p=a.contactProbe??=new Float32Array(3);
    // A descending carom may brush the fingers for several ticks
    // before it reaches the pocket. Carry the last visible elbow
    // response into the next reach instead of starting again from
    // the unopposed motion on every short step.
    const falling=!best.action && (board && ball.vel.y<0 || brushed);
    const previous=falling && (best===brushed && ball.pass.brushPalm ||
      Math.abs(S.gameT-a.boardTime-dt)<1e-5 && a.boardHands);
    let h=+(a.handContact(1,p,null,ball.pos)<a.handContact(0,p,null,ball.pos));
    let held=a.seatPass(ball.pos,dt,'offer',h);
    if(!held){
      h^=1;
      held=a.seatPass(ball.pos,dt,'offer',h);
    }
    if(held && previous && spill){
      // A tipped ball can come back to the same open hand. Do not
      // turn a long instant reach into a catch. Give it the next step.
      a.palm(h,p);
      const j=3*h;
      if(Math.hypot(p[0]-previous[j],p[1]-previous[j+1],p[2]-previous[j+2])>12*dt){
        held=false;a.pendingGive=false;
        if(a.easePalm(h,previous,9.5*dt,j,true))a.body.skin();
      }
    }
    if(!held && previous){
      let moved=false;
      for(let j=0;j<2;j++)if(a.handContact(j,p,null,ball.pos)<BALL_R-.01 &&
         a.easePalm(j,previous,6.5*dt,j*3,true))moved=true;
      if(moved)a.body.skin();
    }
    a.seatPass(ball.pos,dt,'brush',held?h^1:-1);
    // A descending rebound can brush the open guide hand before
    // either palm can support it. Unload the wrist even on a miss.
    if(board || spill || floor){
      const other=a.clearLayupHand(h^1,p,ball.pos,null,dt);
      const free=!held && a.clearLayupHand(h,p,ball.pos,null,dt);
      if(other || free)a.body.skin();
      if(floor){
        floorBrush(a,best.act,held?h:-1);
        // At full reach a brush can finish seating the pads after
        // the first grip solve. Count only an actual skin contact
        // inside the usual 17 cm pocket, not the end of the clip.
        for(let j=0;j<2 && !held;j++){
          if(Math.abs(a.handContact(j,p,null,ball.pos)-BALL_R)>.009)continue;
          a.palm(j,p);
          if(hyp(p[0]-ball.pos.x,p[1]-ball.pos.y,p[2]-ball.pos.z)<.17){
            h=j;held=true;a.pendingGive=true;
          }
        }
      }
      if(!held){
        if(falling){
          const palms=a.boardHands??=new Float32Array(6);
          for(let j=0;j<2;j++){
            if(a.handContact(j,p,null,ball.pos)<BALL_R-.010)
              a.seatPass(ball.pos,dt*.75,'brush',j);
            a.palm(j,palms,j*3);
          }
          a.boardTime=S.gameT;
        }
        return;
      }
      // The free fingers may be between the chest and a descending
      // rebound. Let them give before transferring the ball to a hold.
      if(a.handContact(h^1,p,null,ball.pos)<BALL_R-.012){
        a.yieldToBall(h^1,ball.pos,dt*.5);
        if(a.handContact(h^1,p,null,ball.pos)<BALL_R-.017){
          a.pendingGive=false;
          return;
        }
      }
    }
    if(tap){
      // A tap drops between both hands. Fingertips can already be
      // in its path several samples before either palm can secure it.
      // Let the unladen hands yield, without awarding possession.
      const tip=S.tip,id=best.team*5+best.idx;
      const hands=tip.palms??=[new Float32Array(3),new Float32Array(3)];
      const same=tip.reaching===id && Math.abs(ball.freeT-tip.reachT-dt)<.00001;
      for(let j=0;j<2;j++){
        if(held && j===h)continue;
        a.yieldToBall(j,ball.pos,dt,same?hands[j]:null);
        if(!held)a.palm(j,hands[j]);
      }
      if(!held){
        tip.reaching=id;tip.reachT=ball.freeT;
        return;
      }
    }
    if(best.action==='pickup' && best.act)best.act.collect=new Float32Array(9);
  }
  if(ball.pass?.untouched && !touchInbound(best))return;
  giveBall(best,board?'rebound':'loose');
}


// ================= 得分、死球、發球 =================
function goaltend(sh, q) { sfx.whistle(); cast(['goal'], { pri: 6, ttl: 1 }); refSignal('goal'); const s = S.attack[sh.team]; ball.vel.set(-s * 1.5, -1, rand(-1, 1)); creditBasket(sh.team, sh.shooter, sh.three ? 3 : 2, s, false); }
// 進網的聲音與網子甩動的力道
const netKind = sh => sh && sh.kind === 'dunk' ? 'dunk' : ball.rimTouched ? 'rim' : 'clean';
function scored(s) {
  if (ball.state === 'dead' || ball.state === 'held') return; { const k = netKind(ball.shot); if (ball.state !== 'dead' && ball.state !== 'held') stage.net(s > 0 ? 1 : 0, k === 'dunk' ? 4.8 : k === 'rim' ? 1 : 1.9); }
  if (S.phase === 'contest3') return contest3Scored(); if (S.phase === 'contestD') return contestDScored(); if (S.phase === 'practice') return practiceScored(); if (S.phase !== 'live' && S.phase !== 'ft') return;
  const team = S.attack[0] === s ? 0 : 1, sh = ball.shot;
  // Only a verified crossing sounds the net. Goaltending also awards
  // points via creditBasket, even if the ball never touches the nylon.
  sfx.swish(netKind(sh),ball,camera);
  if (sh && sh.kind === 'ft') {
    relaxAfterScore();
    S.score[team] += 1; faceEvent('ft', sh.shooter, { made: true, team, shot:sh }); S.stats[team].ftm++; sh.shooter.st.ftm++; sh.shooter.st.pts++; PB.shot = null; ftCall(true); sfx.cheer(team === 0 ? 0.5 : 0.15); if (S.phase === 'ft') { S.ft.made = true; ball.state = 'dead'; showGoal(s, 1, sh); return; }
    ball.state = 'dead'; ball.shot = null; S.phase = 'dead'; showGoal(s, 1, sh); S.timer = 1.0; S.poss = 1 - team; S.next = S.pendingEnd ? 'end' : { team: 1 - team, kind: 'baseline', x: s * (HX + 0.5), z: 1.9, live: true }; return;
  }
  creditBasket(team, sh && sh.team === team ? sh.shooter : null, sh && sh.team === team && sh.three ? 3 : 2, s);
}
function relaxAfterScore(shooter=ball.shot?.shooter){
  if(S.phase==='practice'||S.phase==='contest3'||S.phase==='contestD'){
    shooter?.A?.an.reaction?.react(.85,.42,.02,1.2);
  }
  // A scored shot can no longer be contested. Fade only the matching
  // shooting overlay, leaving a live rim grip or new gesture untouched.
  for(const p of players){
    if(!p.A)continue;
    p.A.scoreAge=0;
    p.A.scoreHand=p===shooter ? (p.dunk?.hand??p.A.hand) : -1;
    p.contestT=0;p.contestOf=null;
    if(p.handsUp>0)p.handsUp=Math.min(p.handsUp,.18);
    const o=p.follow?.O;
    if(o && o===p.A.an.ov){o.out=true;o.outT=.19;}
    p.follow=null;
  }
}
function celebrate(team, shooter, big, o = {}) {
  relaxAfterScore(shooter);
  if(o.short){
    // Keep the official make and assist. The scorer is still behind at
    // the final horn. Leave the win celebrations to the end-of-game cue.
    onCourtEvent('score',shooter,{team,big,...o});
    for(const q of players){
      const lost=q.team===team;
      q.A?.an.reaction?.react(lost?-.65:.44,.4,.11,1.25);
      emo(q,lost?(q===shooter?'regret':'sigh'):'relief',1.3,3,.14);
    }
    return;
  }
  faceEvent('score', shooter, { team, big, ...o });
  if (shooter) { shooter.celebT = 1.8; if (big) emote(shooter, 'sig', 0.45); else if (Math.random() < 0.22) emote(shooter, 'fist', 0.5); } for (const q of teams[team]) if (q !== shooter && shooter && hyp(q.pos.x - shooter.pos.x, q.pos.z - shooter.pos.z) < 6 && big) emote(q, 'clap', rand(0.4, 0.9)); for (const q of teams[1 - team]) if (shooter && hyp(q.pos.x - shooter.pos.x, q.pos.z - shooter.pos.z) < 3.5) q.dejT = 1.3; benchReact(team, big); coachReact(team, big ? pick(['cFist', 'gPump', 'gPump2', 'gClap2']) : pick(['cClap', 'gClap', 'gThumb']), big ? 0.9 : 0.35); coachReact(1 - team, big ? pick(['cHead', 'cYell', 'gDrop', 'aThrow', 'gPalm']) : pick(['cYell', 'aChop', 'dThere']), big ? 0.7 : 0.25); if (team === 0) extras.cheer(big); photoFlash(big);
}
function emote(p, kind, delay = 0) { p.emo = { kind, t: -delay }; }
// Keep presentation tied to a confirmed basket, independent of the next possession.
function showGoal(side, pts, shot=ball.shot) {
  // Dunks and tips have their own finish and hang cameras. Retain
  // the rim on other made shots even after the possession flips.
  if(shot && shot.kind!=='jump' && shot.kind!=='layup' && shot.kind!=='hook' && shot.kind!=='ft')return;
  const goal=S.goal={side,pts,finish:shot?.finish,phase:S.phase,age:0};
  // A two-shot of the net and scorer is reserved for a tie or lead
  // change that has already been credited. Keep the live shot neutral.
  if(S.phase==='dead' && S.quarter>=4 && S.clock<=24 && shot?.shooter && shot.kind!=='ft'){
    const team=shot.team,margin=S.score[team]-S.score[1-team];
    if(margin>=0 && margin<=pts){
      goal.team=team;
      goal.slot=shot.shooter.idx;
    }
  }
}
function creditBasket(team, shooter, pts, s, crossed=true) {
  if (ball.shotRec) ball.shotRec.res = 'in'; let asst = null; const sh = ball.shot; if (ball.hRec && sh && sh.kind !== 'ft') ball.hRec.made = true; S.score[team] += pts;
  if (shooter) { S.stats[team].fgm++; shooter.st.fgm++; shooter.st.pts += pts; if (pts === 3) { S.stats[team].tpm++; shooter.st.tpm++; } const a = S.assist; if (a && a.to === shooter && S.gameT - a.t < 5 && a.passer.team === team) { a.passer.st.ast++; asst = a.passer; } }
  const andOne = S.pendingFT && shooter && S.pendingFT.shooter === shooter, k = sh ? sh.kind : 'jump';
  const short=S.quarter>=4 && S.pendingEnd && !S.clock && !andOne && S.score[team]<S.score[1-team];
  S.assist = null; S.run[team] += pts; S.run[1 - team] = 0; if (team === 0) buzz(sh && sh.kind === 'dunk' ? 60 : 25);
  if(short)sfx.cheer(team===0 ? .16 : .45);
  else{
    sfx.cheer(team === 0 ? (pts === 3 ? 1 : 0.7) : 0.25);
    stage.cheer((team === 0 ? 1 : 0.45) * (pts === 3 || k==='dunk' || S.clutch ? 0.95 : 0.42));
  }
  pbpScore(team, shooter, pts, sh, andOne, asst);
  if (pts === 3) refSignal('goal3'); else if (andOne) refSignal('goal'); const big = pts === 3 || andOne || k === 'dunk' || (sh && (sh.buzzer || sh.lateRelease)); celebrate(team, shooter, big, { three: pts === 3, asst, short, shot:sh });
  // Only a confirmed basket can replace the arena ribbon or the score.
  hudT=0;
  const cue=arenaPlay(team,pts,sh,rally,rally.moment);
  if(cue)stage.scoreRibbon(team,TEAM_INFO[team].name,cue);
  if(rally.moment && shooter)rally.moment.scorer=shooter.name;
  if (!short && big && sh && S.gameT - S.lastReplay > 40 && !AUTO && !linked()) { S.highlight = { side: s, kind: sh.kind, who: shooter, three: !!sh.three, clean: sh.finish === 'clean', clu: !!(shooter && shooter.clutched) }; S.lastReplay = S.gameT; }
  ball.state = 'dead'; ball.shot = null; ball.missed = false; S.poss = 1 - team; S.lastScoreSide = s; S.phase = 'dead'; S.timer = S.highlight ? 1.7 : 0.75;
  // Rule 5 V. Use the time on the scoreboard even in a short game.
  // A whistle (including a continuation) already stopped the clock.
  S.runClock=crossed && !andOne && S.clock>(S.quarter>=4?120:60);
  if (crossed) showGoal(s, pts, sh);
  if (andOne) { S.next = { ft: true, shooter, n: 1 }; S.pendingFT = null; S.timer = 1.8; } else if (S.pendingEnd) { S.next = 'end'; S.timer = 1.8; } else S.next = { team: 1 - team, kind: 'baseline', x: s * (HX + 0.5), z: 1.9, live: true };
}
// NBA Rules 5, 7 and 8. First legal contact starts both clocks.
// Control, a steal, and a new shot clock still require a real catch.
function invalidTouch(p,ib){
  return p===ib.thrower || !airborne(p) && groundedOutside(p)>=0;
}
function touchInbound(p){
  const ib=S.phase==='inbound'?S.ib:ball.pass?.untouched;
  if(!ib || ib.step!=='passed')return true;
  if(invalidTouch(p,ib)){
    outOfBounds(ball.pos.x,ball.pos.z,ib.team);
    return false;
  }
  S.ib=null;
  S.phase='live';
  if(ball.pass)ball.pass.untouched=null;
  ball.lastTeam=p.team;
  if(p.team===ib.team){
    const back=!inFront(p.team,p.pos.x);
    if(back && frontThrowRequired()){
      violation('回場違例',true);
      return false;
    }
    S.fc=!back;
    if(S.ibFront || !back)S.bcT=0;
  }
  return true;
}
function outOfBounds(x, z, lastTeam) {
  S.outN = (S.outN || 0) + 1; S.outBy = ball.holder;   // 測試用：test/oob.py 看每一次出界前發生什麼事
  sfx.whistle(); const team = 1 - lastTeam; PB.shot = null; pbpOut(team, !!(ball.pass && ball.pass.from && ball.pass.from.team === lastTeam)); refSignal('out', { dir: S.attack[team] });
  // Charge a single turnover for a lost dribble or an uncollected
  // bad pass. No turnover when the defense knocked the pass away.
  const lost=ball.holder || ball.pass?.from;
  if(lost && lost.team===lastTeam && S.poss===lastTeam){
    S.stats[lastTeam].tov++;lost.st.tov++;
  }
  // An untouched throw goes back to the original mark, even when
  // it crosses the entire court and lands beyond the opposite line.
  const ib=S.phase==='inbound'?S.ib:ball.pass?.untouched;
  if(ib?.step==='passed'){
    S.ib=null;
    deadBall({team,kind:'side',x:ib.spot.x,z:ib.spot.z},1.2);
    return;
  }
  let ix,iz;
  if (Math.abs(x) >= HX && Math.abs(z) < HZ) { ix = Math.sign(x) * (HX + 0.45); iz = Math.abs(z) < 1.4 ? 1.9 * (z < 0 ? -1 : 1) : clamp(z, -HZ + 0.5, HZ - 0.5); } else { iz = Math.sign(z) * (HZ + 0.45); ix = clamp(x, -12.5, 12.5); }
  // A defensive touch out of bounds does not buy eight more seconds.
  // Regaining the ball following a miss off the iron does reset to 14.
  const keep=team===S.poss;
  const rebound=keep && ball.rimTouched && (ball.missed || ball.state==='shot');
  if(rebound)S.shotClock=14;
  const backTime=keep && !S.fc && !rebound ? S.bcT : 0;
  deadBall({team,kind:'side',x:ix,z:iz,keepClock:keep,backTime},1.2);
}
function deadBall(next, t) {
  ball.poke=null;
  S.runClock = false; S.phase = 'dead'; S.timer = t; S.next = next; if (!next.ft && next !== 'end') { S.poss = next.team; pressCall(next); } if (ball.holder && (downed(ball.holder) || airborne(ball.holder))) { const h = ball.holder; releaseBall(h, 'dead'); ball.vel.set(h.vel.x * 0.4, 0, h.vel.z * 0.4); } rbStart(next);
  if (ball.holder) { const h = ball.holder; if (h.A.an.act && h.jy < 0.05 && ['shoot', 'ftshoot', 'pass', 'move', 'layup', 'fake', 'jab'].includes(h.action)) h.A.an.endAct(); if (S.rb) { h.drib = false; h.usedDrib = true; h.passTo = null; if (h.action === 'pass') h.action = null; if (h.A.bl.on) h.A.bl.m = 'hold'; ball.vel.set(0, 0, 0); } else { releaseBall(h, 'dead'); ball.vel.set(h.vel.x * 0.4, 0, h.vel.z * 0.4); } } if (!ball.holder) { ball.vel.y = Math.min(0, ball.vel.y); ball.state = 'dead'; } ball.shot = null; ball.pass = null; for (const p of players) { if (p.action === 'move') p.action = null; p.queue = null; p.appr = null; p.moveOn = 0; p.mv = null; p.sbk = null; p.post = null; p.oop = null; p.biteT = p.breakT = 0; }
}
function startInbound(n) {
  pressCall(n);
  ball.poke=null;
  if (S.rb && S.rb.ft) rbShift(n); if (!n.live && !S.rb) rbReady(n, n.cut); S.phase = 'inbound'; const tm = teams[n.team]; let thrower; if (n.kind === 'baseline') { const gx = n.live ? ball.pos.x : n.x, gz = n.live ? ball.pos.z : n.z, cost = p => (p.role >= 3 ? 0 : 3) + hyp(p.pos.x - gx, p.pos.z - gz); thrower = tm.slice().sort((a, b) => cost(a) - cost(b))[0]; }   /* 進球後：離球近的去撿；裁判遞球的：離發球點近的去發 */ else { let bd = 1e9; for (const p of tm) { const d = hyp(p.pos.x - n.x, p.pos.z - n.z); if (d < bd && p.idx !== 0) { bd = d; thrower = p; } } } if (!thrower) thrower = tm[tm.length > 1 ? 1 : 0];
  const receiver = thrower.idx === 0 ? tm[1] : tm[0], spot = V3(n.x, 0, n.z), inward = V3(-Math.sign(n.x) * (Math.abs(n.x) > HX ? 1 : 0), 0, -Math.sign(n.z) * (Math.abs(n.z) > HZ ? 1 : 0)).normalize(); if (!S.rb) { ball.state = 'dead'; ball.holder = null; } ball.shot = null;
  if (!n.live && !S.rb) { ball.vel.set(0, 0, 0); ball.pos.set(n.x + inward.x * 0.1, BALL_R, n.z + inward.z * 0.1); CAM.cut = true; }
  // Leave a shoe length for the lead foot. Keep the official spot for
  // the referee, the playbook, and the next possession after a violation.
  const stance=spot.clone().addScaledVector(inward,-.32*thrower.scale);
  S.ib = { thrower, receiver, spot, stance, inward, t: 0, step: S.rb ? 'ref' : 'fetch', kind: n.kind, team: n.team }; const keep = n.keepClock && S.poss === n.team; if (S.poss !== n.team || !keep) S.shotClock = n.keepClock ? Math.max(S.shotClock, 14) : 24;
  S.poss=n.team;
  if(!keep)S.passN=0;
  S.ibFront=n.x*S.attack[n.team]>=0;
  S.fc=S.ibFront;
  S.bcT=S.ibFront?0:n.backTime||0; if (n.team === 0 && Math.random() < (S.clutch ? 0.4 : 0.12)) sfx.goTeam(); if (humans.length) followBall(receiver, true, null); else if (n.team === 0) ctrl = receiver; else ctrl = guardOf(receiver);
}
// Distance of the hips beyond the boundary. The official throw-in
// mark is outside the court and must not be used as the line itself.
function inboundDepth(ib){
  const {pos}=ib.thrower,n=ib.inward;
  return n.x ? -n.x*pos.x-HX : -n.z*pos.z-HZ;
}
const inboundFeet=[BN.LFoot,BN.LToe,BN.RFoot,BN.RToe];
function inboundReady(ib){
  const p=ib.thrower,n=ib.inward,P=p.A.body.P;
  if(inboundDepth(ib)<.56*p.scale)return false;
  // A foot can still be planted in bounds while the body moves back.
  for(const bone of inboundFeet){
    const i=3*bone;
    const d=n.x ? -n.x*P[i]-HX : -n.z*P[i+2]-HZ;
    if(d<.045 && P[i+1]<.13*p.scale)return false;
  }
  return true;
}
// Rule 8 III-e. Keep the automatic read on the legal side of the
// line, including the time the receiver needs to plant and turn.
function frontThrowRequired(){
  return S.ibFront && !(S.quarter>=4 && S.clock<=120);
}
function inboundOption(q){
  if(!passOption(q))return false;
  const s=S.attack[q.team];
  return !frontThrowRequired() || q.pos.x*s+Math.min(0,q.vel.x*s)*.35>.20;
}
function updateInbound(dt) {
  const ib = S.ib; ib.t += dt; const th = ib.thrower;
  if (ib.step === 'ref') { if (!S.rb && ib.step === 'ref') { ib.step = 'fetch'; ib.t = 0; } }
  else if (ib.step === 'fetch') {
    const d = hyp(th.pos.x - ball.pos.x, th.pos.z - ball.pos.z); if (!th.action && ball.pos.y < 1.3 && d < 1.5 && ib.t > 0.15) startPickup(th, true); if (th.action === 'pickup' && th.act && th.A.an.f >= th.act.ev.grab - 0.3) ibTake(th); else if (ib.t > 5 && !th.action) { ball.pos.set(th.pos.x + Math.sin(th.facing) * 0.35, 0.9, th.pos.z + Math.cos(th.facing) * 0.35); ibTake(th); } else if (d < 0.9 && ball.pos.y > 0.55 && ball.pos.y < 1.8 && !th.action && handsOn(th, ib.nb = (ib.nb || 0) + dt)) ibTake(th);
  } else if (ib.step === 'wait' && ib.t > 5) { sfx.whistle(); pbpViolation('發球 5 秒'); S.stats[ib.team].tov++; ib.thrower.st.tov++; releaseBall(th, 'dead'); S.ib = null; deadBall({ team: 1 - ib.team, kind: ib.kind, x: ib.spot.x, z: ib.spot.z }, 1.3); return; }
  else if (ib.step === 'wait') {
    const seats=ibSeats(ib.team),go=seats?.find(h=>h.inp.b2Down);
    // Buffer an early pass button just like a tap on a teammate.
    if(go && !ib.tapTo){
      ib.tapTo=go.p===th?ib.receiver:go.p;
      ib.tapBy=go.p;
    }
    if(th.action){ib.t=Math.min(ib.t,.1);return}
    const at=hyp(th.pos.x-ib.stance.x,th.pos.z-ib.stance.z)<.42;
    if((!at && !ib.at && ib.t<4) || !inboundReady(ib)){
      if(!ib.at){
        ib.w=(ib.w||0)+dt;
        if(ib.w<4)ib.t=.05;
      }
      return;
    }
    ib.at=true;
    if (seats) {   // 這隊有真人：由真人決定傳給誰（按手掌傳給自己操作的人、或點隊友）
      if (!ib.hinted) { ib.hinted = true; if (ib.team === 0 && PB.ibn++ < 2) cast(['ibhint'], { pri: 3, ttl: 1.5 }); else for (const h of seats) h.tell('由你這隊發球：按「手掌」或直接點隊友（5 秒內）'); }
      for (const h of seats) if (h.p === th) h.p = seats.some(k => k.p === ib.receiver) ? teams[ib.team].find(q => q !== th && !seats.some(k => k.p === q)) || h.p : ib.receiver;
      if(ib.tapTo && !inboundOption(ib.tapTo)){
        // The receiver may be returning after the whistle. Keep the
        // request while he runs in. A new tap can choose another player.
        if(!ib.tapTo.onCourt || downed(ib.tapTo))ib.tapTo=null;
        return;
      }
      if (ib.tapTo) { let to = ib.tapTo; if (to === th) to = ib.receiver; if (to === th) return; ib.receiver = to; ibPass(th, to); if (!seats.some(h => h.p === to)) { const h = ib.tapBy && seats.find(k => k.p === ib.tapBy) || go || seats[0]; h.p = to; } }
    }
    else if(ib.t>.7){
      if(ibPlan()){
        const q=ibRead(th,ib.t);
        if(q){ib.receiver=q;ibPass(th,q);return}
        if(ib.t<3.6)return;
      }
      let rec=ib.receiver;
      if(!inboundOption(rec)){
        // The point guard may still be returning from the backcourt.
        // Don't spend all five seconds waiting while a wing is free.
        if(ib.t<1.5)return;
        let space=-1;
        for(const q of teams[th.team]){
          if(q===th || q.action || !inboundOption(q) || !laneClear(th,q))continue;
          const open=nearestOpp(q)[1];
          if(open>space){space=open;rec=q}
        }
        if(space<0)return;
        ib.receiver=rec;
      }
      if(nearestOpp(rec)[1]>.8 || ib.t>2.2)ibPass(th,rec);
    }
  } else if (ib.step === 'passed') { if (ball.state === 'held' && ball.holder === th && !th.action && !th.queue && ib.t > 0.5) { ib.step = 'wait'; ib.t = 0.4; ib.at = true; } else if (ball.state === 'held' && ball.holder !== th) { S.phase = 'live'; S.ib = null; } }
}
function ibTake(th) { const ib = S.ib; ball.state = 'held'; ball.holder = th; ball.lastTeam = th.team; ball.shot = null; th.drib = false; th.usedDrib = true; th.A.take(ball.pos.x, ball.pos.y, ball.pos.z, th.act && th.act.c.b != null ? 'act' : 'hold'); ib.step = 'wait'; ib.t = 0; ib.w = 0; }
function ibPass(th, to) { if(!inboundOption(to))return; th.usedDrib = false; doPass(th, to, 10); S.ib.step = 'passed'; S.ib.t = 0; th.noGrabT = 0.8; }

// ================= 換人與體力 =================
// Fixed, read-only seat locations shared by substitutions and bench poses.
const seats=[-1,1].map(side=>Array.from({length:8},(_,i)=>V3(side*(4.2+i*.78),0,-(HZ+2.25))));
const CHAIRS=t=>seats[t];
function benchSeat(p) { const used = new Set(roster[p.team].filter(q => !q.onCourt && q !== p).map(q => q.chair)), chairs = CHAIRS(p.team); for (let i = 0; i < chairs.length; i++) if (!used.has(i)) { p.chair = i; return chairs[i]; } p.chair = 0; return chairs[0]; }
// A scene cut skips the usual unseat blend. Clear its weights too, or
// leanOn / foldArms can override the very first pass reception after a swap.
// Substitutions are a dead-ball cut, just like a timeout restart.
function clearBenchPose(p) {
  p.amb = p.benchLook = null;
  if (!p.A) return;
  p.A.seat = p.A.fold = p.A.hands = null;
  p.A.sl = p.A.fw = 0;
}
// The official admits the substitute at a stoppage. Change the visible
// bodies, slot, defensive assignment, possession and controls together.
// An outgoing uniform must never be crossing a live passing lane.
function changeUniform(p){
  const a=p.A,an=a.an;
  if(an.act)an.endAct();
  a.drop();a.reach[0]=a.reach[1]=null;
  a.rim=a.fix=a.look=null;
  an.pin=an.ov=an.fall=an.cutRead=an.postPose=null;
  an.hipY=0;an.hl=.1;
  clearBenchPose(p);
  p.action=p.act=p.mv=p.sbk=p.buf=p.pre=p.queue=p.quickShot=p.appr=p.sh=null;
  p.gotFrom=p.contestOf=p.boxing=p.lobPl=p.lobCv=null;
  p.contestT=p.rimT=p.upAt=0;p.wantLob=false;
  p.oop=p.dunk=p.post=p.plan=p.pairing=p.cel=p.react=p.passTo=p.follow=p.walkTo=null;
  p.fallen=p.drib=p.usedDrib=p.sprint=false;
  p.jy=p.landT=p.biteT=p.breakT=p.slowT=p.noGrabT=p.moveOn=p.cheerT=0;
  p.cutting=p.keyT=p.dkeyT=p.closeT=p.vcutT=p.relocT=p.boxedT=0;
}
function doSub(out,inn){
  if(!out.onCourt || inn.onCourt || inn.team!==out.team || inn.st.pf>=6 ||
     !inn.A || !out.A || out===S.ft?.shooter)return false;
  const x=clamp(out.pos.x,.65-HX,HX-.65),z=clamp(out.pos.z,.65-HZ,HZ-.65);
  const yaw=out.facing;
  changeUniform(out);changeUniform(inn);
  inn.onCourt=true;inn.idx=out.idx;inn.chair=-1;inn.ftSpot=out.ftSpot;
  out.onCourt=false;out.idx=-1;out.ftSpot=null;
  const c=benchSeat(out);
  setPos(out,c.x,c.z+.05,0);
  // Rebuild the outgoing pose now. Off-camera bench updates can be
  // six frames apart, leaving a second copy of the old lineup visible.
  seq(out,'bLean',{...seatOpt(out,'bLean',c),start:3});
  out.A.seat=out.sitP??={y:.95,z:0};out.sitP.z=c.z-.185;
  out.A.setMode('rest');stepActor(out,1/60);
  setPos(inn,x,z,yaw);inn.A.setMode('ready');
  steer(inn,0,0,yaw);
  if(ctrl===out)ctrl=inn;
  for(const k of humans)if(k.p===out)k.p=inn;
  if(S.rb?.f===out)S.rb.f=inn;
  if(ball.holder===out){
    ball.holder=inn;inn.A.take(ball.pos.x,ball.pos.y,ball.pos.z,'hold');
  }
  rebuildLists();CAM.cut=true;
  return true;
}
function autoSubs(shooter=null,mandatoryOnly=false){
  const msgs=[],reserved=new Set(),pending=[];
  const since=S.subAt??=[-100,-100];
  function swap(out,inn){
    if(!inn || out===shooter || reserved.has(out) || reserved.has(inn) || !doSub(out,inn))return false;
    reserved.add(out);reserved.add(inn);
    since[out.team]=S.gameT;
    msgs.push([out,inn]);
    return true;
  }
  // Honor the user's actual choices before the coach looks for fresh
  // legs. Leave a queued shooter in line until the next legal stoppage.
  const plans=S.subQueue;
  for(const [o,i] of plans){
    if(!o.onCourt || i.onCourt || i.st.pf>=6)continue;
    if((mandatoryOnly && o.st.pf<6) || o===shooter || !i.A)pending.push([o,i]);
    else swap(o,i);
  }
  for(let t=0;t<2;t++){
    const club=roster[t],star=clubAI(t).star;
    const choose=(p,forced)=>club.filter(q=>!q.onCourt && q.A && !reserved.has(q) &&
        q.st.pf<6 && (forced || q.sta>.82))
      .sort((a,b)=>(b.role===p.role)-(a.role===p.role) || b.sta-a.sta)[0];
    // Disqualifications still apply in manual mode, including multiple
    // disqualifications at the same whistle.
    for(const p of teams[t].slice())if(p.st.pf>=6)swap(p,choose(p,true));
    if(mandatoryOnly || !t && !S.autoSub && !AUTO || plans.some(([o])=>o.team===t) ||
       S.gameT-since[t]<Math.min(20,S.qlen*.075))continue;
    // One voluntary change at a time. Five starters can hit the same
    // fatigue threshold on a single possession in a short quarter.
    const margin=p=>p.sta-(p.uid===star?.26:.42);
    const tired=teams[t].filter(p=>p!==shooter && margin(p)<=0)
      .sort((a,b)=>margin(a)-margin(b));
    if(tired.some(p=>swap(p,choose(p,false))))continue;
    for(const q of club.slice(0,5)){
      const ace=q.uid===star;
      if(q.onCourt || q.sta<(ace?.62:.92) || q.st.pf>=6)continue;
      const cur=teams[t].find(p=>p.role===q.role && club.indexOf(p)>=5 && (ace || p.sta<.7));
      if(cur && swap(cur,q))break;
    }
  }
  S.subQueue=pending.filter(([o,i])=>o.onCourt && !i.onCourt);
  if(!msgs.length)return;
  S.trap=S.lowMan=null;S.screen=[null,null];S.off=[null,null];
  msgs.slice(0,2).forEach(([o,i],k)=>pbpSub(o,i,k===0));
  const changes=msgs.filter(([o])=>o.team===myTeam());
  if(changes.length && !AUTO)say(changes.map(([o,i])=>'#'+i.num+' 上場　#'+o.num+' 退場').join('　'));
}

// ================= 暫停 =================
// 發球那隊的真人（單機就是玩家自己）；沒有真人回傳 null，照電腦的方式發
function ibSeats(t) {
  if (AUTO) return null; const L = []; if (ctrl && ctrl.team === t && (!LINK.host || t === 0)) L.push({ get p() { return ctrl; }, set p(v) { ctrl = v; }, inp, tell: say });
  for (const h of humans) if (h.p && h.p.team === t) L.push({ get p() { return h.p; }, set p(v) { h.p = v; }, inp: h.inp, tell: m => tellSeat(h, m) }); return L.length ? L : null;
}
// NBA 5 VI. The game and possession clocks survive a timeout.
function canUserTimeout(){
  if(S.timeouts[0]<=0 || S.pendingEnd)return false;
  if(S.phase==='live')return ball.state==='held' && ball.holder?.team===0;
  if(S.phase==='inbound')return !!S.ib && S.ib.step!=='passed';
  return S.phase==='dead' && S.next?.team!=null && !S.next.ft;
}
function canAdvance(t,n){
  if(S.quarter<4 || S.clock>120 || n?.team!==t || S.attack[t]*n.x>=0)return false;
  if(S.phase==='live'){
    const h=ball.holder;
    return h?.team===t && h.mayAdvance && !h.drib && !h.usedDrib;
  }
  return S.phase==='dead' || (S.phase==='inbound' && S.ib.step!=='passed');
}
function timeoutRestart(){
  if(S.phase==='live'){
    const p=ball.holder.pos;
    return {team:S.poss,kind:'side',x:clamp(p.x,-FT_X,FT_X),z:(p.z<0?-1:1)*(HZ+.45),
      keepClock:true,backTime:S.fc?0:S.bcT};
  }
  if(S.phase==='inbound' && S.ib){
    const {team,kind,spot}=S.ib;
    return {team,kind,x:spot.x,z:spot.z,keepClock:true,backTime:S.fc?0:S.bcT};
  }
  return S.next;
}
function frontRestart(n){
  const team=n.team;
  return {team,kind:'side',x:S.attack[team]*(HX-28*.3048),
    z:(n.z<0?-1:1)*(HZ+.45),keepClock:n.keepClock};
}
function limitTimeouts(){
  if(S.quarter!==4)return;
  const limit=S.clock<=180 && (S.qlen<720 || S.periodTO>=2) ? 2 : 4;
  for(let t=0;t<2;t++)if(S.timeouts[t]>limit)S.timeouts[t]=limit;
}
// In a full 12-minute period, use an existing whistle. A live
// baseline restart is never interrupted for a broadcast break.
function mandatoryTimeout(n){
  if(S.qlen!==720 || S.quarter>4 || S.clock<=0 || S.pendingEnd ||
     n==='end' || n?.live || S.periodTO>=2 || AUTO || linked())return -1;
  if(S.clock>(S.periodTO ? 179 : 419))return -1;
  const t=S.periodTO ? 1-S.firstTO : 0;
  return S.timeouts[t]>0?t:-1;
}
function callTimeout(team,mandatory=false){
  if(S.timeouts[team]<=0)return;
  if(!S.periodTO)S.firstTO=team;
  S.periodTO++;
  const resume=timeoutRestart();
  S.toAdvance=canAdvance(team,resume);
  S.toMandatory=mandatory;
  S.timeouts[team]--;
  limitTimeouts();
  sfx.whistle(); { const d = S.score[team] - S.score[1 - team], ok = () => S.phase === 'timeout'; cast(['to_t'], { team, pri: 6, ttl: 2.5, then: [chain(statLines(1), () => { talk(S.quarter >= 4 && Math.abs(d) <= 6 ? ['toclose', 'to'] : d <= -9 ? ['tolead', 'to'] : 'to', { pri: 5, ok, wait: 0.3, gap: 400 }) || cast(['kto'], { side: true, pri: 6, ttl: 1 }); })] }); }
  S.toResume = resume; S.rb = null; if (ball.holder) releaseBall(ball.holder, 'dead'); ball.state = 'dead'; ball.holder = null; S.phase = 'timeout'; S.runClock = false; for (const p of [...roster[0], ...roster[1]]) p.sta = Math.min(1, p.sta + 0.12);
  for (const t of [0, 1]) teams[t].forEach((p, i) => { const a = i / 5 * Math.PI * 2; p.huddle = V3((t === 0 ? -1 : 1) * 6.4 + Math.cos(a) * 0.95, 0, -(HZ + 0.6) + Math.sin(a) * 0.62); });
  S.toTeam = team; S.showT = AUTO ? 0 : TOS.lead; timeoutUI(true);
}
function updateHuddle(dt) {
  if (S.showT > 0) S.showT -= dt;
  for (const p of players) { if (!p.huddle) continue; const c = (p.team === 0 ? -1 : 1) * 6.4; walkTo(p, p.huddle.x, Math.abs(p.huddle.x - p.pos.x) > 2.8 ? Math.max(p.huddle.z, -4.8) : p.huddle.z, hyp(p.huddle.x - p.pos.x, p.huddle.z - p.pos.z) > 3 ? 4.3 : 2.2, Math.atan2(c - p.pos.x, -(HZ + 0.6) - p.pos.z)); p.A.look = null; p.A.setMode('rest'); stepActor(p, dt); }
}
addEventListener('pointerdown', e => { if (S.phase === 'timeout' && S.showT > 0 && !e.target.closest('#tos')) S.showT = 0; }, true);   // 點一下：跳過教練講話，直接看啦啦隊
// 暫停結束、轉播切回球場：兩隊已經站好等裁判遞球（發球的人在線外、控球後衛在前面接、其他人在自己的位置、防守的人各自顧著對位）。
// 原本十個人從板凳前圍圈的地方走過來，發球點在對面邊線時要等四秒多，裁判等不及就把球丟到場內
function setForInbound(n) {
  const t = n.team, s = S.attack[t], front = inFront(t, n.x), base = n.kind === 'baseline', th = teams[t][base ? 4 : 2], ix = Math.abs(n.x) > HX ? -Math.sign(n.x) : 0, iz = Math.abs(n.z) > HZ ? -Math.sign(n.z) : 0;
  const put = (p, x, z, fx, fz) => { p.fallen = false; p.action = null; if (p.A.an.act) p.A.an.endAct(); p.walkTo = null; p.jy = 0; setPos(p, x, z, Math.atan2(fx - x, fz - z)); };
  teams[t].forEach((p, i) => {
    let x, z; if (p === th) { x = n.x; z = n.z; }
    else if (i === 0) { x = clamp(n.x + ix * 4.2 + (ix ? 0 : front ? -s * 1.2 : s * 0.8), 1 - HX, HX - 1); z = clamp(n.z + iz * 4.0 + (iz ? 0 : (n.z > 0 ? 1.6 : -1.6)), 1 - HZ, HZ - 1); }
    else { const w = toWorld(t, SPOTS[i][0], SPOTS[i][1]); x = front ? w.x : lerp(w.x, n.x, 0.45); z = w.z; const dx = x - n.x, dz = z - n.z, d = hyp(dx, dz); if (d < 4) { x = clamp(n.x + dx / (d || 1) * 4, 1 - HX, HX - 1); z = clamp(n.z + dz / (d || 1) * 4, 1 - HZ, HZ - 1); } }
    put(p, x, z, p === th ? x + ix : n.x, p === th ? z + iz : n.z);
  });
  const bx = basketX(t); teams[1 - t].forEach((q, i) => { const m = teams[t][i], thr = m === th, dx = thr ? ix : bx - m.pos.x, dz = thr ? iz : -m.pos.z, d = hyp(dx, dz) || 1, r = thr ? 1.5 : 1.5; put(q, m.pos.x + dx / d * r, m.pos.z + dz / d * r, m.pos.x, m.pos.z); });
  settle('ready');
}
function endTimeout() { cast(['to_end'], { pri: 4, ttl: 1.5 }); $('subp').classList.remove('show'); timeoutUI(false); S.showT = 0; for (const p of [...roster[0], ...roster[1]]) p.huddle = null; extras.clear(); /* 啦啦隊和吉祥物直接回底線外：畫面切回球場時不能還在球員中間 */ const r=S.toAdvance && TOS.advance ? frontRestart(S.toResume) : S.toResume; S.toAdvance=false; autoSubs(r?.ft?r.shooter:null,!!r?.ft && (r.n>1 || r.keep)); S.toResume = null; if (r && r.ft) startFT(r.shooter, r.n, r.keep); else if (r === 'end') endQuarter(); else { const n = { ...(r || { team: S.poss, kind: 'side', x: 0, z: -(HZ + 0.45) }), live: false, cut: true }; setForInbound(n); startInbound(n); } }
let subSel = null;
function openSubPanel() { const el = $('subp'); el.classList.add('show'); $('subTitle').textContent = '陣容與換人'; $('subGo').textContent = '關閉'; subSel = null; renderSubPanel(); }   // 從暫停選單看能力和換人；比賽叫暫停時用角落的小背號（08b_timeout.js）
function renderSubPanel() {
  const row = (p, onC) => { const queued = S.subQueue.some(([o, i]) => o === p || i === p), pct = Math.round(p.sta * 100); return `<button class="pl${subSel === p ? ' sel' : ''}${queued ? ' q' : ''}${p.st.pf >= 6 ? ' out' : ''}" data-n="${p.num}" data-c="${onC ? 1 : 0}"><b>#${p.num}</b> ${p.name} <span class="ps2">${POS_NAMES[p.role]}</span> <em class="arch">${p.arch}</em> <span class="bar"><i style="width:${pct}%;background:${pct > 60 ? '#5dd36b' : pct > 40 ? '#f2c14e' : '#ff5a4a'}"></i></span> <small>${p.st.pts}分 ${p.st.pf}犯</small><i class="rt">${topRatings(p)}</i></button>`; };
  $('subCourt').innerHTML = teams[0].map(p => row(p, true)).join(''); $('subBench').innerHTML = roster[0].filter(p => !p.onCourt).map(p => row(p, false)).join(''); $('autoSub').textContent = '電腦自動換人：' + (S.autoSub ? '開' : '關'); $('subQ').textContent = S.subQueue.length ? '待換：' + S.subQueue.map(([o, i]) => `#${i.num}↔#${o.num}`).join('　') + '（下次可換人時生效）' : '先點場上球員，再點板凳球員';
}
$('subp').addEventListener('click', e => { const b = e.target.closest('.pl'); if (!b) return; const p = roster[0].find(q => q.num === +b.dataset.n); if (p.st.pf >= 6) return; if (b.dataset.c === '1') subSel = subSel === p ? null : p; else if (subSel) { S.subQueue = S.subQueue.filter(([o, i]) => o !== subSel && i !== p); S.subQueue.push([subSel, p]); subSel = null; } renderSubPanel(); });
$('autoSub').addEventListener('click', () => { S.autoSub = !S.autoSub; renderSubPanel(); });
$('subGo').addEventListener('click', () => { if (S.phase === 'timeout') endTimeout(); else { $('subp').classList.remove('show'); if (S.paused) togglePause(); } });

// ================= 節次 =================
function placeTeams() { S.rb = null; for (const p of players) { if (p.A && p.A.an.act) p.A.an.endAct(); if (p.A) { p.A.drop(); p.A.reach[0] = p.A.reach[1] = null; p.A.an.pin = null; p.A.an.ov = null; } p.vel.set(0, 0, 0); p.jy = 0; p.action = null; p.fallen = false; p.mv = null; p.biteT = p.breakT = 0; p.slowT = 0; p.ftSpot = null; p.drib = false; p.usedDrib = false; p.queue = null; p.appr = null; p.post = null; p.moveOn = 0; } }
// Sample the same referee pose the camera shows. The game loop updates
// the official after the centres, especially noticeable at 30 Hz.
function holdToss(){
  referee.A.inHand(1,_ph);
  ball.pos.set(_ph[0],_ph[1],_ph[2]);
}
function startTipoff(ot,retoss=0) {
  if(!retoss)WD.t=0;
  ball.poke=null;
  // No team controls the toss, including the opening of overtime.
  S.ib=null;S.runClock=false;
  S.phase='tipoff';S.timer=0;S.poss=-1;S.fc=false;S.shotClock=24;hudT=0;
  placeTeams();
  // 其他八個人圍在中圈（半徑 1.83 m）外面，兩隊交錯站、壓低重心等球；跳球的兩個人側身，右肩（撥球的手）靠中線
  const ring = [[2.16, 0.14], [2.14, 0.74], [2.16, -1.84], [2.7, -0.84]]; // 靠鏡頭的正前方留空，看得到跳球的人
  for (const p of players) {
    const side = -S.attack[p.team]; p.tipYaw = null; if (p.idx === 4) { setPos(p, side * 0.52, 0, 0); p.facing = p.tipYaw = Math.atan2(-side, 0) + 1.1; } else { const [r, a] = ring[p.idx], th = a + (side < 0 ? Math.PI : 0); setPos(p, Math.cos(th) * r, Math.sin(th) * r, 0); p.facing = Math.atan2(-p.pos.x, -p.pos.z); }
    p.A.an.place(p.pos.x, p.pos.z, p.facing);
  }
  settle('low'); for (const t of teams) { const c = t[4], q = act(c, 'tipset', 'fTip', { from: 6 + Math.random() * 60 | 0, rate: 0.9 }); q.lp = [q.c.s + 6, q.c.s + 90]; q.hold2 = 99; c.A.an.root.x = c.pos.x; c.A.an.root.z = c.pos.z; }
  ball.missed=false;ball.shot=ball.pass=null;
  ball.state = 'toss'; ball.holder = null; ball.pos.set(0, 1.35, -0.62); ball.vel.set(0, 0, 0); S.tip = { retoss, since:LINK.host?performance.now():0, auto:LINK.vs && retoss>=2, tossed: false, res: false, aiJump: [rand(.30, .42), rand(.28, .45)] };
  if(referee.A){
    amb(referee,null);
    setPos(referee,.3,-.82,-.279);
    seq(referee,'rToss',{start:8,sync:true,hold:{f:db.by.rToss.s+9,r:.02}});
    // The intro can return immediately without another simulation step.
    // Bake frame 8 here, before the first render or network snapshot.
    const A=referee.A;
    A.drop();
    A.reach[0]=A.reach[1]=null;
    // Playing the toss has already consumed the animator's fresh
    // flag. Discard the old arm pose too (previous possession/game).
    A.update(1e-6,false,true);
    holdToss();
  }
  ctrl=teams[0][4];
  // At the start of a match or overtime, each human side needs a
  // jumper. Nobody outside the circle should drive the other centre.
  if(humans.length){
    const away=humans.find(s=>s.team===1),jumper=teams[1][4];
    if(away && away.p!==jumper){
      const old=seatOf(jumper);
      if(old)old.p=away.p;
      away.p=jumper;
    }
    for(const h of humans)if(h.p===ctrl || !h.p?.onCourt || h.team!==h.p.team)seatPick(h);
  }
  // Let both players retry an untouched toss. After two misses the
  // centres contest it automatically, before the dead-ball watchdog.
  if(S.tip.auto){
    const note='雙方都沒碰到球，這次由電腦代跳';
    say(note);
    for(const h of humans)tellSeat(h,note);
  }
  cast(['tip'], { pri: 7, ttl: 2, flush: true });
  document.body.classList.toggle('tiphint',!S.tip.auto);
}
function updateTipoff(dt) {
  if(S.tip.retry){startTipoff(S.quarter>4,S.tip.retoss+1);return}
  S.timer += dt; const tip = S.tip; const RA = referee.A, tf = RA && RA.an.act && RA.an.act.name === 'rToss' ? RA.an.f - RA.an.act.c.s : -1; if (tf >= 0 && S.timer > 0.5 && RA.an.act.hold) RA.an.act.hold = null;
  if (!tip.tossed && (tf >= 50 || S.timer > 2.2)) { tip.tossed = true; if (S.quarter === 1) cast(['tipgo'], { pri: 4, ttl: 1 }); const T = 1.05, y = ball.pos.y; ball.vel.set(-ball.pos.x / T, Math.sqrt(2 * G * Math.max(0.6, 3.95 - y)), -ball.pos.z / T); }
  if(!tip.tossed)return;
  // The referee's wind-up can span different numbers of samples.
  // Everyone reacts to the actual release, including the CPU.
  tip.releaseT??=S.timer;
  for(let t=0;t<2;t++){
    const c=teams[t][4];
    if(isUser(c) && !tip.auto){
      const seat=c===ctrl?null:seatOf(c);
      if((seat?seat.inp:inp).b1Down && tipOk(c)){
        // LINK.rt is the time of the pose the visitor actually saw.
        // Trim only the preparation. Keep at least five frames before
        // takeoff and never change the flight, reach or contact test.
        const lead=seat?.jumpAt==null ? 0 : clamp((performance.now()-seat.jumpAt)*.033,0,5);
        tipJump(c,lead);
      }
    }else if(S.timer-tip.releaseT>tip.aiJump[t] && tipOk(c) && !tip['j'+t]){
      tip['j'+t]=1;
      tipJump(c);
    }
  }
}
// The toss is still neutral until a raised hand actually touches the
// descending ball. Check the same four flight samples as the rim. With
// two contacts in one sample, take the upper boundary of the two
// hands. Even a coarse tick then shows the ball at the first touch.
function tapToss() {
  const tip=S.tip,b=ball.pos;
  if(!tip?.tossed || tip.res || ball.vel.y>=0 || b.y>3.85)return false;
  let win=-1,top=-Infinity;
  for(let t=0;t<2;t++){
    const c=teams[t][4];
    if(!c.tipped || !airborne(c))continue;
    const y=c.A.tipHeight(b);
    // A late hand moving across the axis above a missed toss never
    // touched it. Require contact at the current height too.
    if(y>=b.y && y>top && c.A.handContact(1,_th[1],null,b)<=BALL_R){
      win=t;top=y;
    }
  }
  if(win<0){
    // Neither jumper touched it. Never award a tip by height or luck.
    if(b.y<2.26)tip.retry=true;
    return false;
  }
  b.y=top;
  tip.fold=[0,0];
  const mate=tipOutlet(win),x=mate.pos.x-b.x,z=mate.pos.z-b.z;
  const d=hyp(x,z)||1,T=clamp(.34+.055*d,.418,.53),rate=(d-.46)/(d*T);
  tip.res=true;tip.win=win;tip.to=mate.idx;
  tip.x=mate.pos.x;tip.z=mate.pos.z;tip.until=T+.08;
  ball.state='loose';ball.freeT=0;ball.lastTeam=win;
  ball.vel.set(x*rate,(1.48*mate.scale-b.y)/T+.5*G*T,z*rate);
  S.phase='live';S.poss=-1;S.shotClock=24;
  document.body.classList.remove('tiphint');
  sfx.poke(b,camera);sfx.cheer(.4);
  for(const t of teams){
    const c=t[4];
    c.noGrabT=1.6;
    if(c.action==='tipset')c.A.an.endAct();
  }
  return true;
}
// Tap back to a guard with space to receive. A fixed, lofted ball
// towards the wing used to give the opposite forward a running catch
// well before it got there. The tap remains a contestable loose ball.
function tipOutlet(team){
  const b=ball.pos;
  let best=-Infinity,mate;
  for(const p of teams[team]){
    if(p.idx===4)continue;
    const x=p.pos.x-b.x,z=p.pos.z-b.z,d=hyp(x,z)||1;
    let lane=3;
    for(const q of teams[1-team]){
      if(q.idx===4)continue;
      const dx=q.pos.x-b.x,dz=q.pos.z-b.z,t=clamp((dx*x+dz*z)/(d*d),.32,1);
      lane=Math.min(lane,hyp(dx-t*x,dz-t*z));
    }
    const score=lane-.5*S.attack[team]*x/d-.22*d;
    if(score>best){best=score;mate=p}
  }
  return mate;
}
const tipOk = c => !!c.A && !airborne(c) && (!c.action || c.action === 'tipset');
function tipJump(c,lead=0) { const n = c.team ? 'gt2' : 'gt1', off = db.by[n].i.off; act(c, 'block', n, { from: isUser(c) && !S.tip.auto ? off - 10 + lead : off - 12, key: 'apex', tgt: { x: Math.sign(c.pos.x) * 0.47, z: 0, yaw: Math.atan2(-c.pos.x, 0) + 1.12 }, gain: 1.6, hs: clamp(c.A.an.hopFor(n, 'apex', 3.2 - c.reach, 1.1), 0.9, 2), rate: 1.1, on: k => { if (k === 'land') { c.landT = 0.2; c.A.hands = null; } } }); c.act.ws = c.act.ev.off - 2; c.tipped = true; c.reachBall = 1; c.A.hands = ['relax', 'open']; } // 右手撥球，左手壓低或收在肚子前
function startQuarter() {
  stage.clearRibbon();
  S.hornQuarter=0;
  rally.reset();
  S.periodTO=0;
  if(S.quarter>=5)S.timeouts=[2,2];
  else if(S.quarter===4){
    S.clock=S.qlen;
    limitTimeouts();
  }
  placeTeams(); S.teamFouls = [0, 0]; S.lateFouls = [0, 0]; S.pendingEnd = false; autoSubs(); if (S.quarter >= 5) { S.clock = Math.max(60, Math.round(S.qlen * 5 / 12)); startTipoff(true); cast(['ot'], { pri: 7.5, ttl: 2 }); return; }
  const team = S.quarter === 4 ? 1 - S.arrow : S.arrow; for (const p of players) { const dir = S.attack[p.team], sp = SPOTS[p.idx], w = toWorld(p.team, sp[0], sp[1]); setPos(p, p.team === team ? w.x * 0.3 : -dir * (3 + p.idx * 1.2), p.team === team ? w.z : (p.idx - 2) * 2.3, p.team === team ? Math.atan2(dir, 0) : Math.atan2(-dir, 0)); }
  // 發底線球的長人直接站在線外、接球的控球後衛站在前面幾公尺：原本五個人都從中線附近開始，發球的人要走十八公尺，裁判等不及就把球丟到場內給他
  { const dir = S.attack[team]; setPos(teams[team][4], -dir * (HX + 0.42), 1.9, Math.atan2(dir, 0)); setPos(teams[team][0], -dir * (HX - 4.4), 3.1, Math.atan2(-dir, -0.4)); }
  extras.clear(); settle('ready'); S.clock = S.qlen; { const q = S.quarter; if (!(TK.d = null, talk('pq' + q, { pri: 3, gap: 60, wait: 0.2 }))) cast(['q' + q], { pri: 7, ttl: 2, flush: true }); } startInbound({ team, kind: 'baseline', x: -S.attack[team] * (HX + 0.45), z: 1.9, cut: true });
}
function endQuarter() {
  ball.poke=null;
  periodHorn(S,sfx); S.pendingEnd = false; S.pendingFT = null; S.phase = 'break'; scoutSave(); if (ball.holder) releaseBall(ball.holder, 'dead'); ball.state = 'dead'; ball.holder = null; ball.shot = null; const q = S.quarter, over = q >= 4 && S.score[0] !== S.score[1]; if (over) {
    scoutSave(); S.phase = 'over'; const win = S.score[0] > S.score[1]; faceEvent('end', null, { win: win ? 0 : 1 }); $('brkTitle').textContent = win ? '勝利！' : '比賽結束'; $('brkBtn').textContent = '再來一場'; for (const p of teams[win ? 0 : 1]) emote(p, pick(['fist', 'clap', 'arms']), rand(0, 1.5));
    if (S.mode === 'series') { const sr = S.series; sr.wins[win ? 0 : 1]++; const done = sr.wins[0] >= 4 || sr.wins[1] >= 4; $('brkTitle').textContent = done ? (sr.wins[0] >= 4 ? '🏆 總冠軍！' : '系列賽落敗') : `第 ${sr.game} 戰${win ? '勝利' : '落敗'}`; $('brkBtn').textContent = done ? '開始新的系列賽' : `第 ${sr.game + 1} 戰`; S.seriesTxt = `　系列賽 ${TEAM_INFO[0].name} ${sr.wins[0]}:${sr.wins[1]} ${TEAM_INFO[1].name}`; if (done) S.series = { wins: [0, 0], game: 1 }; else sr.game++; store.set('series', S.series); }
    sfx.cheer(win ? 1 : 0.3); stage.cheer(win ? 1 : 0.3);
  } else { $('brkTitle').textContent = q === 2 ? '中場休息' : (q >= 4 ? '平手！進入延長賽' : QNAME(q) + '結束'); $('brkBtn').textContent = '繼續'; }
  $('brkSub').textContent = `${TEAM_INFO[0].name} ${S.score[0]} : ${S.score[1]} ${TEAM_INFO[1].name}` + (q === 2 && !over ? '　下半場交換場地' : '') + (over && S.seriesTxt ? S.seriesTxt : ''); S.seriesTxt = '';
  if (over) { const all = [...roster[0], ...roster[1]].filter(p => p.st.sec > 0), gs = p => p.st.pts + p.st.reb * 1.2 + p.st.ast * 1.5 + (p.st.stl + p.st.blk) * 2 - p.st.tov + (p.team === (S.score[0] > S.score[1] ? 0 : 1) ? 4 : 0), mvp = S.mvp = all.sort((a, b) => gs(b) - gs(a))[0]; if (mvp) $('brkSub').textContent += `\n全場最佳：${TEAM_INFO[mvp.team].name} #${mvp.num} ${mvp.name}　${mvp.st.pts} 分 ${mvp.st.reb} 籃板 ${mvp.st.ast} 助攻`; }
  pbpBreak(); boxTab = 0; renderBox(); if (over) setTimeout(() => $('brk').classList.add('show'), AUTO ? 0 : 1800); else if (AUTO || MANUAL || !VO.side.length) showBreak(); else S.brkT = 6.5; for (const p of [...roster[0], ...roster[1]]) p.sta = Math.min(1, p.sta + (q === 2 ? 0.5 : 0.2));
}

// ================= 暫停畫面 =================
// 整個畫面留給中場的啦啦隊，不蓋面板。換人直接在左下角：場上五個人的小背號，點一個、上面跳出板凳，再點一個就換好，暫停結束時上場。
// 開頭先看大螢幕和教練圍圈（lead 秒，點一下跳過），接著一直跳到按「回到比賽」。
const TOS = { lead: 3.6, sel: null };
function selectSpot(advance){
  TOS.advance=advance;
  $('toFront').setAttribute('aria-pressed',String(advance));
  $('toOriginal').setAttribute('aria-pressed',String(!advance));
}
function timeoutUI(on) {
  TOS.sel = null; document.body.classList.toggle('tshow', on); const show = on && !AUTO && !LINK.guest; $('tos').classList.toggle('show', show);
  $('toSpot').hidden=!(show && S.toTeam===0 && S.toAdvance);
  if(on)selectSpot(true);
  if (show) { $('toLeft').textContent = `${S.toMandatory?'官方暫停':TEAM_INFO[S.toTeam].name+'暫停'}${S.toTeam ? '' : `　剩 ${S.timeouts[0]} 次`}`; renderTos(); }
}
function renderTos() {
  const at = p => roster[0].indexOf(p), chip = (p, o) => { const pct = Math.round(p.sta * 100), out = p.st.pf >= 6; return `<button class="tc${o.sel ? ' sel' : ''}${o.q ? ' q' : ''}${out ? ' out' : ''}" data-${o.slot != null ? 'slot' : 'in'}="${o.slot ?? at(p)}"${out && o.slot == null ? ' disabled' : ''}><b>${p.num}</b><em>${p.st.pf >= 4 ? p.st.pf + '犯' : POS_NAMES[p.role]}</em><span>${p.name}</span><i style="width:${pct}%;background:${pct > 60 ? '#5dd36b' : pct > 40 ? '#f2c14e' : '#ff5a4a'}"></i></button>`; };
  const plan = o => { const q = S.subQueue.find(x => x[0] === o); return q ? q[1] : o; };
  $('toFive').innerHTML = teams[0].map((o, i) => chip(plan(o), { slot: i, sel: TOS.sel === o, q: plan(o) !== o })).join('') + `<button id="toAuto">自動換人<b>${S.autoSub ? '開' : '關'}</b></button>`;
  // 板凳：已經要上場的不列；這個位置原本換過人，就把原來那位放第一個，可以換回來
  const o = TOS.sel, back = o && plan(o) !== o ? [o] : [], L = o ? [...back, ...roster[0].filter(p => !p.onCourt && !S.subQueue.some(x => x[1] === p)).sort((a, b) => (b.role === o.role) - (a.role === o.role))] : [];
  $('toBench').innerHTML = L.map(p => chip(p, {})).join(''); $('toBench').classList.toggle('show', L.length > 0);
}
$('tos').addEventListener('click', e => {
  if (S.phase !== 'timeout') return; const b = e.target.closest('button'); if (!b) return;
  if(b.id==='toFront' || b.id==='toOriginal')return selectSpot(b.id==='toFront');
  if (b.id === 'toGo') return endTimeout(); if (b.id === 'toAuto') S.autoSub = !S.autoSub;
  else if (b.dataset.slot) { const o = teams[0][+b.dataset.slot]; TOS.sel = TOS.sel === o ? null : o; }
  else if (b.dataset.in && TOS.sel) { const p = roster[0][+b.dataset.in]; S.subQueue = S.subQueue.filter(x => x[0] !== TOS.sel && x[1] !== p); if (p !== TOS.sel) S.subQueue.push([TOS.sel, p]); TOS.sel = null; buzz(12); }
  renderTos();
});
// 啦啦隊的鏡頭：正面全景 → 貼地從左滑到右 → 斜側面 → 跟著一位的半身 → 高處俯看，每個停幾秒就切
const DCAM = [
  { t: 6, f: u => [[0, 2.9 + .5 * u, 11.6 - 1.0 * u], [0, .82, 0], 9.8 - .5 * u] },
  { t: 5, f: u => [[-4.4 + 8.8 * u, .75, 6.6], [-2.0 + 4.0 * u, 1.0, 0], 6.2] },
  { t: 4.5, f: u => [[6.6 - .8 * u, 1.7, 5.6 - .4 * u], [.2, 1.1, -.1], 6.0] },
  { t: 5, who: 1, f: u => [[1.0 - .7 * u, 1.45, 3.7 - .3 * u], [0, 1.15, 0], 2.9] },
  { t: 5, f: u => [[-2.4 + 2.4 * u, 6.2, 8.4], [0, .15, 0], 11] },
  { t: 4.5, f: u => [[-6.4 + .8 * u, 1.3, 4.6], [-.2, 1.15, 0], 5.6] },
];
function danceCam(t) {
  const k3 = 1 - Math.exp(-realDt * 3), sum = DCAM.reduce((a, c) => a + c.t, 0); let r = t % sum, k = 0; while (r > DCAM[k].t) r -= DCAM[k++].t; const c = DCAM[k], [p, l, w] = c.f(r / c.t); let ox = 0, oz = 0;
  if (c.who) { const L = dancers.filter(d => d.A && !d.hidden), d = L[(Math.floor(t / sum) * 2 + 1) % Math.max(1, L.length)]; if (d) { const P = d.A.body.P; if (danceCam.k !== k) danceCam.o = [P[0], P[2]]; danceCam.o[0] = lerp(danceCam.o[0], P[0], k3); danceCam.o[1] = lerp(danceCam.o[1], P[2], k3); [ox, oz] = danceCam.o; } }
  danceCam.k = k; camera.position.set(p[0] + ox, p[1], p[2] + oz); camLook.set(l[0] + ox, l[1], l[2] + oz); camera.lookAt(camLook); setFov(w, camera.position.distanceTo(camLook), c.who ? 1.9 : 2.6);
}


// ================= 數據表、熱區圖 =================
let boxTab = 0;
function renderBox() {
  const st = S.stats; const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '-';
  const r = (lbl, f) => `<tr><td>${f(0)}</td><th>${lbl}</th><td>${f(1)}</td></tr>`;
  const team = `<table class="tm"><tr><td class="t0">${TEAM_INFO[0].name}</td><th></th><td class="t1">${TEAM_INFO[1].name}</td></tr>` +
    r('投籃', t => `${st[t].fgm}/${st[t].fga} ${pct(st[t].fgm, st[t].fga)}`) + r('三分', t => `${st[t].tpm}/${st[t].tpa}`) + r('罰球', t => `${st[t].ftm}/${st[t].fta}`) +
    r('籃板', t => st[t].reb) + r('抄截', t => st[t].stl) + r('火鍋', t => st[t].blk) + r('失誤', t => st[t].tov) + r('犯規', t => st[t].pf) + '</table>';
  const ps = boxTab > 1 ? '' : roster[boxTab].map(p => `<tr><td>#${p.num}</td><td class="nm">${p.name}</td><td>${POS_NAMES[p.role]}</td><td>${Math.round(p.st.sec / 60 * 12 * 60 / S.qlen)}</td><td><b>${p.st.pts}</b></td><td>${p.st.reb}</td><td>${p.st.ast}</td><td>${p.st.stl}</td><td>${p.st.blk}</td><td>${p.st.fgm}/${p.st.fga}</td><td>${p.st.tpm}/${p.st.tpa}</td><td>${p.st.ftm}/${p.st.fta}</td><td>${p.st.pf}</td></tr>`).join('');
  const tabs = `<div class="tabs"><button data-t="2" class="${boxTab === 2 ? 'on' : ''}">全隊</button><button data-t="0" class="${boxTab === 0 ? 'on' : ''}">${TEAM_INFO[0].name}</button><button data-t="1" class="${boxTab === 1 ? 'on' : ''}">${TEAM_INFO[1].name}</button><button data-t="3" class="${boxTab === 3 ? 'on' : ''}">投籃熱區</button></div>`;
  if (boxTab === 3) { renderHeat(tabs); return; }
  $('brkStats').innerHTML = tabs +
    (boxTab === 2 ? team : `<div class="scrollable box"><table class="ps"><tr><th>背號</th><th>球員</th><th>位置</th><th>上場</th><th>得分</th><th>籃板</th><th>助攻</th><th>抄截</th><th>火鍋</th><th>投籃</th><th>三分</th><th>罰球</th><th>犯規</th></tr>${ps}</table></div><div class="note">上場時間換算成 12 分鐘一節</div>`);
}
$('brkStats').addEventListener('click', e => {
  const b = e.target.closest('button[data-t]'); if (b) { boxTab = +b.dataset.t; renderBox(); return; }
  const h = e.target.closest('button[data-ht]'); if (h) { heatSel.team = +h.dataset.ht; heatSel.num = null; renderBox(); return; }
  const n = e.target.closest('button[data-hn]'); if (n) { heatSel.num = n.dataset.hn === '' ? null : +n.dataset.hn; renderBox(); }
});
// ---- 投籃熱區圖：半場、三個區域依命中率上色，進球實心點、沒進叉叉 ----
const heatSel = { team: 0, num: null };
function heatZone(r) { if (r.three) return 2; return (Math.abs(r.v) < KEY_HALF && r.dep < 5.79) ? 0 : 1; }
function renderHeat(tabs) {
  const all = (S.shots || []).filter(r => r.team === heatSel.team);
  const list = heatSel.num == null ? all : all.filter(r => r.num === heatSel.num);
  const nums = [...new Set(all.map(r => r.num))].sort((a, b) => a - b);
  const z = [0, 1, 2].map(i => { const a = list.filter(r => heatZone(r) === i); return [a.filter(r => r.made).length, a.length]; });
  const pct = ([m, a]) => a ? Math.round(m / a * 100) + '%' : '-';
  const chips = `<div class="tabs hchips"><button data-ht="0" class="${heatSel.team === 0 ? 'on' : ''}">${TEAM_INFO[0].name}</button><button data-ht="1" class="${heatSel.team === 1 ? 'on' : ''}">${TEAM_INFO[1].name}</button><span class="sep"></span><button data-hn="" class="${heatSel.num == null ? 'on' : ''}">全隊</button>${nums.map(n => `<button data-hn="${n}" class="${heatSel.num === n ? 'on' : ''}">#${n}</button>`).join('')}</div>`;
  $('brkStats').innerHTML = tabs + chips + `<div class="heat"><canvas id="heatC" width="400" height="300"></canvas><table class="tm hz"><tr><th>禁區</th><td>${z[0][0]}/${z[0][1]}</td><td>${pct(z[0])}</td></tr><tr><th>中距離</th><td>${z[1][0]}/${z[1][1]}</td><td>${pct(z[1])}</td></tr><tr><th>三分</th><td>${z[2][0]}/${z[2][1]}</td><td>${pct(z[2])}</td></tr></table></div><div class="note">紅色＝手感熱（命中率高）、藍色＝手感冷；● 進球　✕ 沒進</div>`;
  const c = $('heatC'), g = c.getContext('2d');
  const W = c.width, H = c.height, k = Math.min(W / (2 * HZ), H / HX);
  const X = v => W / 2 + v * k, Y = dep => dep * k; // 底線在上方
  const bD = HX - BASKET_X;
  const heatCol = ([m, a]) => { if (!a) return 'rgba(255,255,255,0.05)'; const f = m / a; return f >= 0.5 ? 'rgba(230,70,40,0.55)' : f >= 0.4 ? 'rgba(240,170,40,0.45)' : f >= 0.3 ? 'rgba(150,150,160,0.35)' : 'rgba(50,110,230,0.5)'; };
  g.fillStyle = '#2a2018'; g.fillRect(0, 0, W, H);
  const arcPath = () => { const a0 = Math.acos(THREE_SIDE / THREE_R); g.beginPath(); g.moveTo(X(-THREE_SIDE), 0); g.lineTo(X(-THREE_SIDE), Y(bD + Math.sin(a0) * THREE_R)); g.arc(X(0), Y(bD), THREE_R * k, Math.PI - a0, a0, true); g.lineTo(X(THREE_SIDE), 0); g.closePath(); };
  g.fillStyle = heatCol(z[2]); g.fillRect(0, 0, W, Y(HX));
  arcPath(); g.fillStyle = '#2a2018'; g.fill(); g.fillStyle = heatCol(z[1]); g.fill();
  g.fillStyle = '#2a2018'; g.fillRect(X(-KEY_HALF), 0, KEY_HALF * 2 * k, 5.79 * k); g.fillStyle = heatCol(z[0]); g.fillRect(X(-KEY_HALF), 0, KEY_HALF * 2 * k, 5.79 * k);
  g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 1.5;
  g.strokeRect(1, 1, W - 2, Y(HX) - 2); arcPath(); g.stroke();
  g.strokeRect(X(-KEY_HALF), 0, KEY_HALF * 2 * k, 5.79 * k);
  g.beginPath(); g.arc(X(0), Y(5.79), CIRCLE_R * k, 0, Math.PI); g.stroke();
  g.beginPath(); g.arc(X(0), Y(bD), RA_R * k, 0, Math.PI); g.stroke();
  g.beginPath(); g.arc(X(0), Y(HX), CIRCLE_R * k, Math.PI, 0); g.stroke();
  g.strokeStyle = '#ff7a1a'; g.lineWidth = 2; g.beginPath(); g.arc(X(0), Y(bD), RIM_R * k, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(X(-0.915), Y(HX - BOARD_X)); g.lineTo(X(0.915), Y(HX - BOARD_X)); g.stroke();
  for (const r of list) {
    // 起跳後身體會飄，點畫在三分線附近時依實際判定推到線的正確那一側
    let v = r.v, dp = r.dep; const rd = hyp(v, dp - bD), corner = Math.abs(v) >= THREE_SIDE - 0.05 && dp < bD + 2.6;
    if (r.three && !corner && rd < THREE_R + 0.18) { const k2 = (THREE_R + 0.18) / (rd || 1); v *= k2; dp = bD + (dp - bD) * k2; }
    if (!r.three && rd > THREE_R - 0.18) { const k2 = (THREE_R - 0.18) / rd; v *= k2; dp = bD + (dp - bD) * k2; }
    if (!r.three && Math.abs(v) > THREE_SIDE - 0.18) v = Math.sign(v) * (THREE_SIDE - 0.18);
    const x = X(clamp(v, -HZ + 0.2, HZ - 0.2)), y = Y(clamp(dp, 0.2, HX - 0.2));
    if (r.made) { g.fillStyle = '#ffd23a'; g.strokeStyle = '#3a2400'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, 4.5, 0, Math.PI * 2); g.fill(); g.stroke(); }
    else { g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(x - 3.5, y - 3.5); g.lineTo(x + 3.5, y + 3.5); g.moveTo(x + 3.5, y - 3.5); g.lineTo(x - 3.5, y + 3.5); g.stroke(); }
  }
}
function continueBreak() {
  $('brk').classList.remove('show');
  if (S.practiceDone) { S.practiceDone = false; startPractice(false); return; }
  if (S.boxFromPause) { S.boxFromPause = false; togglePause(); return; }
  if (S.phase === 'over' && S.mode === 'three') { startThree(); return; }
  if (S.phase === 'over' && S.mode === 'dunk') { startDunk(); return; }
  if (S.phase === 'over') { newGame(); return; }
  if (S.quarter === 2) S.attack = [-S.attack[0], -S.attack[1]];
  S.quarter++;
  startQuarter();
}
$('brkBtn').addEventListener('click', () => LINK.guest ? linkSend({ k: 'cont' }) : continueBreak());

import {indirectPass} from './passing.js';

// ================= AI =================
// ================= AI =================
const SPOTS = [[7.9, 0], [6.1, 5.0], [6.1, -5.0], [1.0, 7.05], [1.6, -2.95]];
function toWorld(team, u, v) { const s = S.attack[team]; return { x: s * BASKET_X - s * u, z: v }; }
// ================= 快攻跑道 =================
// 誰跑哪一條看現在站在哪裡，不看位置號碼（原本固定照號碼，右邊的人常常斜著橫切到左邊，擠在持球人身邊）：
// 左右兩翼先往邊線拉開再往前衝、一個人直衝籃下（走持球人的另一側）、最後面那個跟在弧頂。持球的人換了就重分，原本的跑道優先留著
const PERM4 = (() => { const o = []; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) for (let c = 0; c < 4; c++) for (let d = 0; d < 4; d++) if (new Set([a, b, c, d]).size === 4) o.push([a, b, c, d]); return o; })();
function transRoles(t, h) {
  const T = S.trans; if (!T || !h) return null; if (T.h === h && T.R) return T.R; const old = T.R, L = teams[t].filter(p => p !== h), bx = basketX(t), s = S.attack[t], hs = h.pos.z >= 0 ? 1 : -1; if (L.length < 4) return null;
  // 0 左翼（z 負）、1 右翼、2 衝籃下、3 跟進
  const cost = (p, k) => { const u = (bx - p.pos.x) * s, big = p.role >= 3, keep = old && old.get(p) === k ? -1.6 : 0; return keep + (k < 2 ? Math.abs(p.pos.z - (k ? 6.2 : -6.2)) * 0.75 + u * 0.22 + (big ? 3.2 : 0) - (p.three - 1) * 2.5 : k === 2 ? u * 0.42 + (big ? -2.2 : 0.6) - (p.canDunk ? 0.8 : 0) + (Math.sign(p.pos.z) === hs ? 0.6 : 0) : -u * 0.3 + (big ? 0 : 0.4)); };
  let best = null, bc = 1e9; for (const P of PERM4) { let c = 0; for (let i = 0; i < 4; i++) c += cost(L[i], P[i]); if (c < bc) { bc = c; best = P; } }
  T.h = h; T.side = hs; T.R = new Map(L.map((p, i) => [p, best[i]])); return T.R;
}
function transLane(p) {
  const t = p.team, bs = ball.state === 'pass' && ball.pass ? ball.pass.to : ball.holder, R = transRoles(t, bs && bs.team === t ? bs : null) || S.trans.R, k = R ? R.get(p) ?? 3 : [3, 1, 0, 3, 2][p.idx], bx = basketX(t), s = S.attack[t], u = (bx - p.pos.x) * s, hs = S.trans.side || 1;
  if (k < 2) { const z = k ? 1 : -1; if (u < 10 && u > .5 && !globalThis.NOSTRIDE && breakOpen(p) && !teams[t].some(m => m !== p && m !== bs && distB(m) < distB(p) && distB(m) < 6)) return toWorldZ(t, 1.1, z * .8);   /* 前面沒有人：不跑去底角，直接往籃下切 */ if (u > 8.5) return { x: p.pos.x + s * 6.5, z: z * 6.35 }; const w = toWorld(t, 1.5, 6.7); return { x: w.x, z: z * 6.7 }; }
  if (k === 2) return u > 6 ? { x: p.pos.x + s * 6, z: -hs * 2.3 } : toWorldZ(t, p.keyT > 0.9 ? 1.4 : 1.2, -hs * (p.keyT > 0.9 ? 3.0 : 1.0));
  return toWorldZ(t, 8.2, -hs * 2.8);
}
const toWorldZ = (t, u, z) => ({ x: basketX(t) - S.attack[t] * u, z });
function offenseSpot(p) {
  if (p.keyT > 1.2 && ball.holder !== p && ball.state !== 'shot') { const sd = Math.abs(p.pos.z) > 0.3 ? Math.sign(p.pos.z) : p.cutSide > 0 || p.idx % 2 ? 1 : -1; if (p.cutting > 0) p.cutting = 0; return { x: p.pos.x, z: sd * (KEY_HALF + 0.75), run: true }; } // 3 秒：不管在跑什麼戰術，在禁區待太久就先出來
  if (p.fkT > 0 && p.fk) return { x: p.fk.x, z: p.fk.z, run: true };   // 先往球的方向上來騙一下（10i_mates.js）
  if (p.cutting > 0) return p.cutWay != null && isUser(ball.holder) ? cutAround(p, cutTarget(p)) : cutTarget(p);
  // 快攻：兩翼沿邊線衝到底角／側翼，大個子一個衝籃下、一個在後面跟
  const tr = S.trans;
  if (tr && tr.team === p.team && ball.holder !== p) {
    return transLane(p);
  }
  if (p.vcutT > 0 && p.vc) { const c = p.vcutT > p.vc.pop ? p.vc.in : p.vc.out; return { x: c.x, z: c.z, run: true }; }
  if (p.vcutT > 0) { const base = SPOTS[p.idx]; return p.vcutT > 0.6 ? toWorld(p.team, Math.max(1.2, base[0] - 2.4), base[1] * 0.75) : toWorld(p.team, base[0] + 0.4, base[1] * 1.05); }
  const scr = S.screen[p.team];
  if (scr && scr.screener === p) return screenSpot(p, scr);
  { const bs = bookSpot(p); if (bs) return bs; }   // 正在跑戰術（10f_playbook.js）
  const ob = offSpot(p); if (ob) return ob;
  let [u, v] = SPOTS[p.idx];
  const h = ball.holder;
  const play = S.play[p.team];
  const bs = h ? (h.pos.z >= 0 ? 1 : -1) : 1;
  if (play === 'post') {
    if (p.role === 4) { u = 1.7; v = bs * (KEY_HALF + 0.5); }
    else if (p.role === 3) { u = 5.4; v = -bs * 1.8; }
    else if (p.idx === 2) { u = 1.0; v = -bs * 7.05; }
  } else if (play === 'pnr') {
    if (p.role === 3) { u = 1.0; v = 7.05; } else if (p.idx === 2) { u = 1.0; v = -7.05; }
  } else if (play === 'three' && (p.idx === 1 || p.idx === 2)) {
    // 射手繞掩護：在籃下與側翼／底角之間來回
    p.runT = (p.runT || 0) + S.dt;
    const ph = Math.floor((p.runT + p.idx * 1.6) / 3.2) % 2;
    const sd = p.idx === 1 ? 1 : -1;
    if (ph === 0) { u = 1.6; v = sd * 1.9; } else { u = p.idx === 1 ? 6.6 : 0.9; v = sd * (p.idx === 1 ? 4.6 : 7.0); }
  } else if (play === 'three' && p.role >= 3) { u = 4.2; v = (p.role === 3 ? 1 : -1) * 3.0; }
  let w = toWorld(p.team, u, v);
  if (h && h !== p && h.team === p.team) {
    const d = hyp(h.pos.x - w.x, h.pos.z - w.z);
    if (d < 2.8) { const away = Math.sign(v - h.pos.z) || 1; w = toWorld(p.team, Math.max(1.0, u - 1.5), clamp(v + away * 2.6, -7.1, 7.1)); }
  }
  if (p.relocT > 0) w = toWorld(p.team, clamp(u + p.reloc[0], 0.9, 8.2), clamp(v + p.reloc[1], -7.1, 7.1)); // 傳球後換位置
  // 拉開空間：跟隊友站太近（3m 內）就往外推開
  for (const t of teams[p.team]) {
    if (t === p || t === h) continue;
    const dx = w.x - t.pos.x, dz = w.z - t.pos.z, d = hyp(dx, dz);
    if (d < 3.0 && d > 0.01) { const k = (3.0 - d) * 0.6; w = { x: w.x + dx / d * k, z: clamp(w.z + dz / d * k, -7.2, 7.2) }; }
  }
  // 原本站三分線外的人，推開後也要留在線外（射手不要被擠進線內）
  const base = toWorld(p.team, u, v);
  if (isThreeSpot(base.x, base.z, p.team) && !isThreeSpot(w.x, w.z, p.team)) {
    const bx2 = basketX(p.team), dx = w.x - bx2, dz = w.z, dd = hyp(dx, dz) || 1;
    if (Math.abs(dz) >= THREE_SIDE - 0.3 && Math.abs(dx) < 4.2) w = { x: w.x, z: Math.sign(dz) * 7.05 };
    else w = { x: bx2 + dx / dd * 7.75, z: clamp(dz / dd * 7.75, -7.2, 7.2) };
  }
  // 3 秒：在禁區待太久就出來
  if (p.keyT > 1.6) w = { x: w.x, z: (p.pos.z < 0 ? -1 : 1) * (KEY_HALF + 0.7) };
  return w;
}
// 同一時間只有一個人可以離開自己的人去幫忙擋持球人：已經指派協防的、籃下負責封的、弱側縮進來的優先，都沒有就挑離切入路線最近的那個。
// 原本「站在路線上的人不用讓開」對五個人都成立，持球人一往裡切，全部的人都留在他身邊
function soleHelper(h) {
  const t = 1 - h.team, K = S.soleH || (S.soleH = {}); if (K.at === S.gameT && K.h === h) return K.p;
  const prim = guardOf(h), hs = S.helpRot && S.helpRot[t]; let best = null, bs = 1e9;
  if (hs && hs.handler === h && hs.helper) best = hs.helper;
  else if (S.back && S.back.team === h.team && S.back.rim) best = S.back.rim;   // 回防時守籃下的那個
  else if (S.defense[t] === 'zone' && teams[t][4]) best = teams[t][4];
  else for (const q of teams[t]) {
    if (q === prim || !solid(q) || downed(q)) continue; const hd = distB(h) || 1, lx = (basketX(h.team) - h.pos.x) / hd, lz = -h.pos.z / hd, ex = q.pos.x - h.pos.x, ez = q.pos.z - h.pos.z, a = ex * lx + ez * lz;
    const c = (a < 0.3 ? 6 : 0) + Math.abs(ex * lz - ez * lx) + 0.35 * Math.max(0, a) - (q.rimT > 0 ? 3 : 0) - (S.lowMan && S.lowMan.p === q ? 1.2 : 0) - (K.p === q ? 0.6 : 0); if (c < bs) { bs = c; best = q; }
  }
  K.at = S.gameT; K.h = h; K.p = best; return best;
}
// 區域防守（照位置守，同時認人）：球一離手就往接球的人那邊移，不等他接到；每個人顧自己那一區裡最近的對手，離球一個傳球的往他身上靠、弱側的縮回來。
// 原本只看持球人的位置平移，射手站在兩個人的區域中間就沒人管，空檔出手將近一半
const ZONE = [[6.3, 2.0], [6.3, -2.0], [2.6, 4.4], [2.6, -4.4], [1.6, 0]];
function zonePlan(t) {
  const o = 1 - t, K = (S.zoneP || (S.zoneP = [null, null])); if (K[t] && K[t].at === S.gameT) return K[t]; const H = ball.holder && ball.holder.team === o ? ball.holder : ball.state === 'pass' && ball.pass && ball.pass.to.team === o && !ball.pass.lob ? ball.pass.to : null;
  const A = K[t] = { at: S.gameT, H, on: null, m: [null, null, null, null, null] }; if (!H) return A; const W_ = ZONE.map(z => toWorld(o, z[0], z[1])); let bd = 5.2;
  for (const q of teams[t]) { if (isUser(q) || downed(q)) continue; const w = W_[q.idx], d = hyp(w.x - H.pos.x, w.z - H.pos.z) * 0.65 + hyp(q.pos.x - H.pos.x, q.pos.z - H.pos.z) * 0.35 - (S.zoneBall === q ? 0.7 : 0); if (d < bd) { bd = d; A.on = q; } }
  const L = []; for (const q of teams[t]) if (q !== A.on) for (const e of teams[o]) { if (e === H) continue; const w = W_[q.idx], d = hyp(w.x - e.pos.x, w.z - e.pos.z); if (d < 5.2) L.push([d + (ball.holder ? 0 : 0) - 0.03 * hyp(e.pos.x - H.pos.x, e.pos.z - H.pos.z), q, e]); }
  L.sort((a, b) => a[0] - b[0]); const used = new Set(); for (const [, q, e] of L) if (!A.m[q.idx] && !used.has(e)) { A.m[q.idx] = e; used.add(e); }
  if (fresh3(t)) for (const e of teams[o]) { if (e === H || used.has(e) || distB(e) < 3.6) continue; let b = null, bq = 9; for (const q of teams[t]) { if (q === A.on || A.m[q.idx] || q.idx === 4) continue; const w = W_[q.idx], d = hyp(w.x - e.pos.x, w.z - e.pos.z); if (d < bq) { bq = d; b = q; } } if (b) { A.m[b.idx] = e; used.add(e); } }   // 一區擠了兩個人：離得最近、手上沒人的隊友也要認一個
  S.zoneBall = A.on; return A;
}
// 區域防守的補防：外圍那個人被過了、球往籃下來，離補防點最近的（通常是中鋒）站出去擋，他原本顧的那個人由最近的隊友縮進來接手
function zoneHelp(t, A, H) {
  if (A.hz !== undefined) return A.hz; A.hz = null; if (H !== ball.holder || S.phase !== 'live') return null; const d = distB(H) || 1, bx = basketX(H.team), into = ((bx - H.pos.x) * H.vel.x - H.pos.z * H.vel.z) / d, on = A.on, front = on && ((on.pos.x - H.pos.x) * (bx - H.pos.x) + (on.pos.z - H.pos.z) * -H.pos.z) / d > 0.35 && hyp(on.pos.x - H.pos.x, on.pos.z - H.pos.z) < 1.7;
  if (!(into > 1.6 && d < 7 || d < 3.4) || front && d > 3.4 && into < 3) return null; const hp = helpSpot(H); let a = null, ad = 4.6, b = null, bd = 5; for (const q of teams[t]) { if (q === on || isUser(q) || downed(q) || !solid(q)) continue; const e = hyp(q.pos.x - hp.x, q.pos.z - hp.z) - (q.idx === 4 ? 0.6 : 0); if (e < ad) { ad = e; a = q; } } if (!a) return null;
  const m = A.m[a.idx]; for (const q of teams[t]) { if (q === on || q === a || isUser(q) || downed(q) || !solid(q)) continue; const e = m ? hyp(q.pos.x - m.pos.x, q.pos.z - m.pos.z) : hyp(q.pos.x - bx, q.pos.z); if (e < bd) { bd = e; b = q; } } return A.hz = { a, b, m, x: hp.x, z: hp.z };
}
function zoneSmart(p) {
  const o = 1 - p.team, A = zonePlan(p.team), H = A.H; if (!H) return null; const bx = basketX(o), w = toWorld(o, ZONE[p.idx][0], ZONE[p.idx][1]);
  if (A.on === p) { const gx = bx - H.pos.x, gz = -H.pos.z, g = hyp(gx, gz) || 1, l = g < 9 ? 1.0 : 1.5, far = hyp(H.pos.x - p.pos.x, H.pos.z - p.pos.z); if (H === ball.holder && far < 2.4 && !H.post && !H.action) return onBallSpot(p, H, { x: gx / g, z: gz / g }, (H.vel.x * gx + H.vel.z * gz) / g, l); return { x: H.pos.x + gx / g * l, z: H.pos.z + gz / g * l, face: H, run: far > 2.4 }; }
  if (fresh3(p.team)) { const hz = zoneHelp(p.team, A, H); if (hz) { if (hz.a === p) return { x: hz.x, z: hz.z, face: H, run: true, spd: 1 }; if (hz.b === p) { const m = hz.m; return m ? { x: m.pos.x * 0.72 + bx * 0.28, z: m.pos.z * 0.72, face: H, run: true, spd: 1 } : { x: bx - Math.sign(bx) * 1.3, z: Math.sign(p.pos.z || 1) * 0.9, face: H, run: true }; } } }
  let x = w.x + clamp((H.pos.x - w.x) * 0.25, -1.4, 1.4), z = w.z + clamp((H.pos.z - w.z) * 0.3, -1.6, 1.6); const e = A.m[p.idx]; if (!e) return { x, z, face: H };
  if (fresh3(p.team) && distB(e) < 4.2) { const rx = bx - e.pos.x, rz = -e.pos.z, r = hyp(rx, rz) || 1, qx = H.pos.x - e.pos.x, qz = H.pos.z - e.pos.z, q = hyp(qx, qz) || 1, k = globalThis.ZI || [0.5, 0.4]; return { x: e.pos.x + e.vel.x * 0.15 + rx / r * Math.min(k[0], r * 0.4) + qx / q * k[1], z: e.pos.z + e.vel.z * 0.15 + rz / r * Math.min(k[0], r * 0.4) + qz / q * k[1], face: H, run: hyp(e.pos.x - p.pos.x, e.pos.z - p.pos.z) > 1.6 }; }   // 籃下的人：站在球和他中間、靠籃框半步，不讓球輕鬆塞進來
  if (fresh3(p.team)) {   // 認了人：縮在自己那一區沒關係，但球傳過去時要來得及伸手干擾。離球越近（傳球越快）就要站得越近；不會投的人可以放遠一點
    const Z = globalThis.ZT || [1.4, 0.12, 2.4, 0.6], near = hyp(e.pos.x - H.pos.x, e.pos.z - H.pos.z), out = isThreeSpot(e.pos.x, e.pos.z, e.team), sl = p.idx === 4 && distB(e) > 5 ? 3.4 : distB(e) < 3.6 ? 0.9 : clamp(Z[0] + Z[1] * (near - 3.5), 1.2, Z[2]) + (out && e.three < 0.95 ? Z[3] : out ? 0 : 0.35), ex = x - e.pos.x, ez = z - e.pos.z, l = hyp(ex, ez) || 1;
    if (l > sl) { x = e.pos.x + ex / l * sl; z = e.pos.z + ez / l * sl; } return { x, z, face: H, run: hyp(x - p.pos.x, z - p.pos.z) > 1.8 };
  }
  const dx = bx - e.pos.x, dz = -e.pos.z, l = hyp(dx, dz) || 1, tx = e.pos.x + dx / l * 1.3, tz = e.pos.z + dz / l * 1.3, near = hyp(e.pos.x - H.pos.x, e.pos.z - H.pos.z), f = (near < 6 ? 0.62 : near < 9 ? 0.42 : 0.26) + (e.three > 1.05 && isThreeSpot(e.pos.x, e.pos.z, e.team) ? 0.1 : 0) - (p.idx === 4 && l > 5 ? 0.35 : 0);
  x = lerp(x, tx, f); z = lerp(z, tz, f); return { x, z, face: H, run: hyp(x - p.pos.x, z - p.pos.z) > 2.2 };
}
function zoneSpot(p) {
  if (fresh(p.team)) { const r = zoneSmart(p); if (r) return r; }
  const h = ball.holder, offT = 1 - p.team;
  const Z = [[6.3, 2.0], [6.3, -2.0], [2.6, 4.4], [2.6, -4.4], [1.6, 0]];
  const [u, v] = Z[p.idx];
  const w = toWorld(offT, u, v);
  const bp = h ? h.pos : ball.pos;
  // 整個區域往球的方向移動
  const dx = clamp((bp.x - w.x) * 0.25, -1.4, 1.4), dz = clamp((bp.z - w.z) * 0.3, -1.6, 1.6);
  let x = w.x + dx, z = w.z + dz;
  if (h && h.team === offT) {
    // 球進到誰的區域，誰就上前防持球者
    let best = null, bd = 1e9;
    for (const q of teams[p.team]) { const ww = toWorld(offT, Z[q.idx][0], Z[q.idx][1]); const d = hyp(ww.x - h.pos.x, ww.z - h.pos.z) - (S.zoneBall === q ? 0.8 : 0); if (d < bd) { bd = d; best = q; } }
    S.zoneBall = best;   // 球在兩個區域中間時由同一個人守到底，不會兩個人一起上來
    if (best === p && bd < 4.2) { const bx = basketX(offT); const toB = new THREE.Vector3(bx - h.pos.x, 0, -h.pos.z).normalize(); x = h.pos.x + toB.x * 1.2; z = h.pos.z + toB.z * 1.2; }
  }
  return { x, z, face: h || null };
}
// 對方起手投籃：離他最近的人往前踏一大步、舉手封，站到他身前一個手臂的距離（留落地的空間，不撞上去）。
// 原本只有「機率起跳」這一種反應，沒起跳的人就站在一公尺半外看他投
function closeOut(p) {
  const sh = p.contestOf; if (!(p.upAt > 0) || !fresh(p.team) || !sh || S.gameT < p.upAt) return null;
  if (S.gameT - p.upAt > 1.1 || sh.action !== 'shoot' || !(ball.holder === sh || ball.shot && ball.shot.shooter === sh && ball.state === 'shot' && S.gameT - p.upAt < 0.75)) { p.upAt = 0; return null; }
  const bx = basketX(sh.team), dx = p.pos.x - sh.pos.x, dz = p.pos.z - sh.pos.z, d = hyp(dx, dz) || 1, gx = bx - sh.pos.x, gz = -sh.pos.z, g = hyp(gx, gz) || 1, ux = dx / d * 0.6 + gx / g * 0.4, uz = dz / d * 0.6 + gz / g * 0.4, u = hyp(ux, uz) || 1;
  if (ball.holder === sh && d < 2.1 && !p.action) p.handsUp = Math.max(p.handsUp || 0, 0.42);
  const r = 0.94 - 0.12 * lineD(p.team); return { x: sh.pos.x + ux / u * r, z: sh.pos.z + uz / u * r, face: sh, spd: 1, lunge: true };
}
// 守持球人：看他的速度預判，他一起步就往他要去的那條線前面擋（原本要等目標點偏了 0.7 公尺才動，每次都慢半拍被一步過）。
// 難度低的對手預判得少
// 他做招式的時候有沒有看穿：看穿就照樣跟著他的重心走，沒看穿就慢半拍。一直用同一招（10h_scout.js 記的 mv）越來越容易被看穿
function readMove(p, h) {
  const M = h.action === 'move' && (h.mv || h.sbk); if (!M) return false;
  if (M.seen == null) M.seen = Math.random() < clamp(0.22 * p.def / (p.team === 1 ? D().react : 1) + 0.8 * scMove(scoutRead(h), h.mv ? h.mv.kind : 'stepback'), 0, 0.92);
  return M.seen;
}
function onBallSpot(p, m, toB, into, gap) {
  const sp = hyp(m.vel.x, m.vel.z), R = scoutRead(m), dB = distB(m), hot = scHot(R, m.pos.x, m.pos.z, m.team), OB = globalThis.OB || [1, 1], WL = lineD(p.team), L = 0.22 * (1 + 0.5 * WL) * clamp(p.def, 0.8, 1.25) / (p.team === 1 ? D().react : 1) * (fresh3(p.team) && dB > 6.6 && into < 2.4 ? OB[0] : 1); let ux = toB.x, uz = toB.z;
  if (WL && dB < 9) gap *= 1 - 0.22 * WL;   // 防守型的球隊貼得更近，他一起步就更早擋到他要走的線上
  if (guardLine(p.team)) gap = Math.min(gap, 0.85); if (R) gap = clamp(gap - 0.14 * R.three - 0.16 * hot + SCW.gap * R.drive * smooth(5, 7, dB) * (1 - hot), 0.8, 1.7);   // 愛投的貼近一點，愛切的退半步
  if (sp > 1.4 && into > 0.4) { const k = clamp((into - 0.4) / 2.6, 0, 1) * 0.55 * (1 + 0.3 * WL) * (fresh3(p.team) && dB > 6.6 && into < 2.4 ? OB[1] : 1) * (1 - 0.5 * hot); ux = ux * (1 - k) + m.vel.x / sp * k; uz = uz * (1 - k) + m.vel.z / sp * k; const l = hyp(ux, uz) || 1; ux /= l; uz /= l; }
  if (R && R.fav && R.fav.k > 0.15) {   // 他正往最愛的那個點走：先到那裡等，不是跟在旁邊跑
    const s = S.attack[m.team], fx = s * (BASKET_X - R.fav.u), fz = R.fav.v * s, ex = fx - m.pos.x, ez = fz - m.pos.z, e = hyp(ex, ez) || 1, go = (m.vel.x * ex + m.vel.z * ez) / e;
    if (e < 5.2 && (go > 1 || e < 1)) { const bx = basketX(m.team), g = hyp(bx - fx, fz) || 1, w = Math.min(0.85, R.fav.k * 1.1) * smooth(5.2, 3.4, e), q = e < 1 ? 0.82 : 0.6; return { x: lerp(m.pos.x + m.vel.x * L + ux * gap, fx + (bx - fx) / g * q, w), z: lerp(m.pos.z + m.vel.z * L + uz * gap, fz - fz / g * q, w), face: m, onb: sp }; }
  }
  let sx = 0, sz = 0; if (R && R.side) { const w = R.side * SCW.shade * smooth(3.5, 6, dB); sx = toB.z * w; sz = -toB.x * w; }   // 知道他愛往哪一側切：先站偏那一側，逼他走另一邊
  return { x: m.pos.x + m.vel.x * L + ux * gap + sx, z: m.pos.z + m.vel.z * L + uz * gap + sz, face: m, onb: sp };
}
// 弱側低位的人縮進去多深：對方在外面運球時縮一半，正往裡切、背框、或已經到罰球線附近才整個縮到籃下
function lowIn(h, t) {
  const want = !h || h.post || S.helpNeed ? 1 : Math.max(0.48 + 0.15 * paintD(t), smooth(0.15, 0.7, drivePressure(h)), smooth(7.4, 5.6, distB(h))), L = S.lowA || (S.lowA = [0.5, 0.5]);
  return L[t] = clamp(lerp(L[t], want, 1 - Math.exp(-S.dt / (want > L[t] ? 0.12 : 0.4))), 0.3, 1);
}
// 防高球：會灌籃、外線不準的人站在籃下兩到五公尺，持球的人又看得到他的時候，守他的人要站在他和籃框之間深一點，球拋起來才來得及跳過去撥。
// 對方很愛傳高球（10h_scout.js 記的 lob）就再深一點
function lobSag(h, man, dB) {
  if (!h || h.team !== man.team || !man.canDunk || man.three >= 0.95 || dB < 1.6 || dB > 5.6 || !S.fc) return 0; const d = distB(h); if (d < 3 || d > 11) return 0;
  const R = scoutRead(h); return (0.13 + 0.12 * (R ? R.lob : 0)) * smooth(5.6, 4.4, dB);
}
const h0f = p => ball.holder && ball.holder.team !== p.team && guardOf(ball.holder) === p && !isUser(p) && foulNow(p.team);
function defenseSpot(p) {
  const sch = S.defense[p.team];
  if (sch === 'zone' && !foulNow(p.team) && S.fc && S.poss === 1 - p.team) return zoneSpot(p);
  if (sch === 'press' && pressing(p.team)) { const ps = pressSpot(p); if (ps) return ps; }
  if (p.rimT > 0 && p.contestOf && (ball.holder === p.contestOf || (ball.shot && ball.shot.shooter === p.contestOf))) { const sh = p.contestOf, rx = basketX(sh.team), dx = sh.pos.x - rx, dz = sh.pos.z, l = hyp(dx, dz) || 1, r = Math.min(0.9, l * 0.5); return { x: rx + dx / l * r, z: dz / l * r, face: sh, run: true }; }   // 對方起步上籃或灌籃，這個人是籃下負責封的（notifyShot）：擋到他和籃框之間
  { const cv = screenCover(p); if (cv) return cv; }   // 對付持球掩護（10f_playbook.js）
  if (h0f(p)) { const h = ball.holder; return { x: h.pos.x + h.vel.x * 0.2, z: h.pos.z + h.vel.z * 0.2, face: h, run: true, spd: 1 }; }   // 要故意犯規停錶：直接上去抱
  const man = manOf(p);   // 照對位；玩家操作的人自己上去防別人防的持球人時兩個人換防（userSwitch），原本防持球人的電腦隊友改去顧玩家丟下的那個人
  const bx = basketX(1 - p.team), s = S.attack[1 - p.team];
  const toB = new THREE.Vector3(bx - man.pos.x, 0, -man.pos.z); const dB = toB.length(); toB.normalize();
  let x, z, hurry = false, jog = false;   // hurry：這個位置要全速跑過去（協防）；jog：用一般跑步的速度過去，不套滑步防守的速度上限
  const manBack = (man.pos.x * s) < -1;
  const h = ball.holder;
  if (h === man) {
    if (manBack) { const w = toWorld(1 - p.team, 10.5, man.pos.z * 0.6); return { x: w.x, z: w.z, face: man }; }
    // 在他的射程內要貼到一個手臂的距離，不然拔起來投就是空檔；他起速往裡衝時退半步。不會投的人放遠一點防切入
    const into = (man.vel.x * toB.x + man.vel.z * toB.z), range = man.three >= 1.05 ? 9.2 : man.three >= 0.9 ? 8.5 : 6.2, gap = dB < range && man === ball.holder && fresh(p.team) ? clamp(0.98 + Math.max(0, into) * 0.13, 0.98, 1.5) : clamp(dB * 0.15 + 0.9, 1.0, 1.6);
    if (fresh(p.team) && !h.post && (!h.action || readMove(p, h))) return onBallSpot(p, man, toB, into, h.action ? Math.min(gap, 0.9) : gap);
    x = man.pos.x + toB.x * gap; z = man.pos.z + toB.z * gap;
  } else {
    const bp = h ? h.pos : ball.pos, low = S.lowMan && S.lowMan.p === p ? S.lowMan : null;
    if (low) { const a = lowIn(h, p.team), mx = lerp(man.pos.x, bx, 0.12), mz = man.pos.z * 0.88; x = lerp(mx, low.x, a); z = lerp(mz, low.z, a); jog = hyp(x - p.pos.x, z - p.pos.z) > 2; }   // 弱側低位的人：縮到禁區邊（pickLow）；離得遠就用跑的過去，不是一路滑步
    else {
    // 外線射手只放半步，弱側長人才縮進禁區。
    const shooter = isThreeSpot(man.pos.x, man.pos.z, man.team) && man.three >= .95;
    const sr = h && h.team !== p.team ? scoutRead(h) : null, hog = sr ? sr.hog * SCW.pack : 0;   // 一直自己切、很少傳的人：大家往禁區縮，逼他把球傳出來
    const sag = shooter ? (.105 + .15 * hog) * (1 - .55 * lineD(p.team)) : .205 + .13 * hog + .05 * paintD(p.team)+ lobSag(h, man, dB), LA = .32 * lineD(p.team), mx = man.pos.x + man.vel.x * LA, mz = man.pos.z + man.vel.z * LA;   // 防守型的球隊跟著對手的跑動提前移動，不是等他跑開了才追
    x = mx + (bx - mx) * sag; z = mz * (1 - sag);
    const tb = hyp(bp.x - x, bp.z - z) || 1;
    const deny = sr && sr.top === man.num && distB(man) > 3.5 ? sr.topK : 0, help = Math.min(shooter ? (.48 + .5 * hog) * (1 - .5 * lineD(p.team)) : .87 + .4 * hog, tb * (.13 + .07 * hog));
    if (deny) { x = lerp(x, man.pos.x + (bp.x - man.pos.x) / (tb + 0.5) * 1.05, 0.75 * deny); z = lerp(z, man.pos.z + (bp.z - man.pos.z) / (tb + 0.5) * 1.05, 0.75 * deny); }   // 他最愛傳的那個人：站進傳球路線
    x += (bp.x - x) / tb * help; z += (bp.z - z) / tb * help;
    // 無球側若有隊友即將補到同一點，往自己的對位靠回，讓出協防路線。
    if (S.fc && h && h.team !== p.team) {
      let separation = 0;
      for (const q of teams[p.team]) {
        if (p === q || !solid(q)) continue;
        const d = hyp(x-q.pos.x-.22*q.vel.x, z-q.pos.z-.22*q.vel.z);
        separation = Math.max(separation, 1-smooth(1.25, 2.65, d));
      }
      const gap = hyp(x-man.pos.x, z-man.pos.z);
      const back = separation * clamp(1-.78/(gap || 1), 0, 1);
      x += (man.pos.x-x)*back; z += (man.pos.z-z)*back;
    }
    }
    // 協防與包夾：持球者切入禁區，或在低位持球太久
    // 不是在防持球人的人，不能站到持球人身邊（那等於包夾）：外線至少離他 2.8 公尺，他越靠近籃框範圍越小（禁區裡本來就該縮過去）；自己防的人本來就在持球人旁邊時，最近只能到「那個人離持球人距離」的八成五；自己防的人正在幫持球人擋人時可以近一點（退在掩護的後面等，不貼上去）。協防、輪轉另外算
    const keepOff = () => { if (h && h.team !== p.team && S.phase === 'live') {
      if (p === soleHelper(h)) { const hd = distB(h) || 1, lx = (basketX(h.team) - h.pos.x) / hd, lz = -h.pos.z / hd; if (h.vel.x * lx + h.vel.z * lz > 1.2 && (x - h.pos.x) * lx + (z - h.pos.z) * lz > 0.3 && Math.abs((x - h.pos.x) * lz - (z - h.pos.z) * lx) < 1.5) return; }   // 他正往籃框切、這個人就站在他的路上：不讓開
      const sc = S.screen[h.team], md = hyp(man.pos.x - h.pos.x, man.pos.z - h.pos.z), rm = Math.min(clamp(distB(h) * 0.42, 0.9, 2.8), Math.max(0.9, md * 0.85), sc && sc.screener === man && sc.stage !== 'roll' && sc.stage !== 'pop' ? 1.9 : 9), ex = x - h.pos.x, ez = z - h.pos.z, e = hyp(ex, ez);
      if (e < rm) {
        const dx = man.pos.x - x, dz = man.pos.z - z, qa = dx * dx + dz * dz;
        if (qa > 0.01 && md > rm + 0.05) { const qb = 2 * (ex * dx + ez * dz), t = Math.min(1, (-qb + Math.sqrt(qb * qb - 4 * qa * (e * e - rm * rm))) / (2 * qa)); x += dx * t; z += dz * t; }   // 往自己防的人那邊退到範圍外（他本來就該在那個人附近）。沿半徑往外推的話，被推出去的幾個人會擠在持球人防守者的背後
        else { let ux = ex, uz = ez, ul = e; if (e < 0.25) { ux = man.pos.x + (bx - man.pos.x) * 0.3 - h.pos.x; uz = man.pos.z * 0.7 - h.pos.z; ul = hyp(ux, uz) || 1; } x = h.pos.x + ux / ul * rm; z = h.pos.z + uz / ul * rm; }
      }
    } };
    keepOff();
    const hs=S.helpRot?.[p.team];
    if(hs?.helper===p && h===hs.handler){   // 協防是這一格開頭指派的；輪到這個人想的時候持球人可能已經把球傳出去或投出去（h 是空的），那就不再去補
      // 協防的人擋在持球人和籃框之間、靠籃框這一頭等他（helpSpot），稍微偏向自己來的那一側
      const hp = helpSpot(h), lane = hp.lane, side = Math.sign((p.pos.z-h.pos.z)*lane.x - (p.pos.x-h.pos.x)*lane.z) || 1;
      x = hp.x - lane.z*side*.3; z = hp.z + lane.x*side*.3; hurry = true;   // 用跑的到位：慢慢滑過去的話他已經上完籃了
    }
    // The second line stays in its passing lane. Do not send a third
    // defender into a double-team or pull the on-ball defender away.
    if (h && S.fc && h.team!==p.team && p!==hs?.helper && !low) {
      let sx=0,sz=0;
      for(const q of teams[p.team]){
        if(q===p || !solid(q) || downed(q))continue;
        const dx=x-q.pos.x-.18*q.vel.x,dz=z-q.pos.z-.18*q.vel.z;
        const dist=hyp(dx,dz),w=1-smooth(.95,2.55,dist);
        const tangent=(-toB.z*dx+toB.x*dz)/(dist||1);
        const sign=Math.abs(tangent)>.16?Math.sign(tangent):Math.sign(p.idx-q.idx);
        sx-=toB.z*w*sign;sz+=toB.x*w*sign;
      }
      const gain=Math.min(.60,.72/(hyp(sx,sz)||1));
      x=clamp(x+sx*gain,-HX+.48,HX-.48);
      z=clamp(z+sz*gain,-HZ+.48,HZ-.48);
      keepOff();   // 往旁邊錯開之後可能又站進持球人身邊：再推出去一次
    }
    // 輪轉：有人去協防時，離得最近的隊友補到協防者原本盯的人和籃框之間
    if(hs?.rot===p){
      const m=hs.man, a=distB(m)<3?.7:.45;
      x=lerp(x,m.pos.x*.84+bx*.16,a);z=lerp(z,m.pos.z*.84,a); keepOff();   // 去補隊友的人，不是去夾持球的人
      jog=hyp(x-p.pos.x,z-p.pos.z)>1;   // 用跑的過去：滑步過去的話球都傳到了人還在半路
    }
  }
  // 剛換對位、剛協防完，離自己的人太遠：用跑的回去。原本是蹲著慢慢滑過去，那幾秒他就站在持球人旁邊、自己的人沒人守
  if (h !== man && h && h.team !== p.team && !hurry && !(S.lowMan && S.lowMan.p === p) && distB(man) < 9.6) { const g = hyp(p.pos.x - man.pos.x, p.pos.z - man.pos.z), far = hyp(x - p.pos.x, z - p.pos.z); if (g > 2.7 && far > 0.9) jog = true; if (g > 4 && far > 1.6) hurry = true; }
  // 防守 3 秒：沒貼人就別一直待在禁區
  if (!(hurry && helpStay(p)) && p.dkeyT > 1.4 && (inKey(x, z, S.attack[1 - p.team]) || inKey(p.pos.x, p.pos.z, S.attack[1 - p.team]))) { z = (p.pos.z < 0 ? -1 : 1) * (KEY_HALF + 0.6); x = p.pos.x; return { x, z, face: h || null, run: p.dkeyT > 2.2 }; }
  if ((x - bx) * -s > 15) x = bx - s * 15;
  return { x, z, face: h || null, run: hurry, jog };
}
function predictLanding() {
  const p = ball.pos.clone(), v = ball.vel.clone();
  for (let i = 0; i < 60; i++) { if (v.y < 0 && p.y < 2.6) break; v.y -= G * 0.03; p.addScaledVector(v, 0.03); }
  p.x = clamp(p.x, -HX + 0.3, HX - 0.3); p.z = clamp(p.z, -HZ + 0.3, HZ - 0.3);   // 落點在界外：在線內等，不要跑到界外去站著接
  return p;
}
// 誰去追沒人的球、追到哪裡：把球接下來兩秒多的路線算出來，看每個人最早在哪一點攔得到，朝那一點跑（跑向球「現在」的位置會永遠跟在球後面）。
// 快出界的球：最後碰到球的那隊一定要去救，追不到也要追到線邊；另一隊等它出界就是自己的球，攔得到才去
const _route = [], _cb = V3();
function chasers() {
  const lp = predictLanding(), res = new Set(), at = new Map(), loose = ball.state === 'loose'; let out = 9; _route.length = 0;
  if (loose) for (let i = 1; i <= 24; i++) { const t = i * 0.1, B = ballAt(t, _cb); if (out > 8 && (Math.abs(B.x) > HX + BALL_R || Math.abs(B.z) > HZ + BALL_R)) out = t; _route.push({ t, x: B.x, y: B.y, z: B.z }); if (t > out + 0.35) break; }
  for (const t of teams) {
    const s = t.slice().sort((a, b) => hyp(a.pos.x - lp.x, a.pos.z - lp.z) - hyp(b.pos.x - lp.x, b.pos.z - lp.z));
    if (!s.length) continue;
    if (!loose || reboundPhase()) { res.add(s[0]); if (s[1] && (ball.missed || ball.state === 'shot')) res.add(s[1]); continue; }   // 投籃後讓第二人進來卡位
    const L = s.map(q => { let hit = null; if (!downed(q) && q.noGrabT < 0.5) for (const R of _route) if (R.y < 2.3 && eta(q, R.x, R.z, 0.5) <= R.t) { hit = R; break; } const e = hit || _route[_route.length - 1] || lp; return { q, e, k: hit ? hit.t : 5 + hyp(q.pos.x - e.x, q.pos.z - e.z) * 0.2 }; }).sort((a, b) => a.k - b.k);
    if (!L.length) continue;   // 練習模式只有一個人，另一隊是空的
    const mine = ball.lastTeam === t[0].team, go = c => { res.add(c.q); at.set(c.q, { x: clamp(c.e.x, -HX + 0.2, HX - 0.2), z: clamp(c.e.z, -HZ + 0.2, HZ - 0.2), t: Math.min(c.e.t ?? 1, out) }); };
    if (out < 9 && !mine && L[0].k > out) continue;   // 對方碰出去的、攔不到：讓它出界
    go(L[0]); if (isUser(L[0].q) && L[1]) go(L[1]); if (out < 9 && !globalThis.N2C) { let n = null, nd = 2.6; for (const c of L) { const d = hyp(c.q.pos.x - ball.pos.x, c.q.pos.z - ball.pos.z); if (d < nd && !downed(c.q)) { nd = d; n = c; } } if (n && !res.has(n.q)) go(n); }   // 最近的是玩家操作的人：他不一定會去追，隊友也要去
  }
  return { set: res, lp, at };
}
function reboundPhase() {
  if (S.phase !== 'live') return false;
  if (ball.state === 'shot') return ball.missed || (ball.shot && ball.shot.kind !== 'ft' && ball.shot.t > 0.15 && ball.shot.kind !== 'dunk');
  return ball.state === 'loose' && ball.missed && ball.pos.y > 1.4;
}
// 卡位：球一出手就分好誰擋誰。不是「各自找自己防的人」——補防之後站的位置早就亂了，還去追自己的人就會跟在他背後跑，人家已經站在籃下。
// 五個防守者對五個進攻者，挑「在他衝到籃下之前擋得到他前面」的分法；玩家操作的人只有真的站在對手前面才算數，不然那個對手由隊友去擋
function boxDuty(t, offT, bx) {
  const B = S.boxD; if (B && B.sh === ball.shot && B.t === t && S.gameT - B.at < 0.35) return B;
  const rim = { x: bx - S.attack[offT] * 0.8, z: 0 }, need = teams[offT].map(m => {
    const x = m.pos.x + m.vel.x * 0.25, z = m.pos.z + m.vel.z * 0.25, dx = rim.x - x, dz = -z, d = hyp(dx, dz) || 1, k = Math.min(0.75, d * 0.6), go = eta(m, rim.x, rim.z, 0.8);
    return { m, d, go, x: x + dx / d * k, z: z + dz / d * k, w: downed(m) ? 0.1 : clamp(2.1 - 0.75 * go, 0.25, 1.8) * (m.role >= 3 ? 1.15 : 1) * (0.7 + 0.3 * m.reb) };
  });
  const cost = teams[t].map((q, i) => need.map(n => { const user = isUser(q), e = eta(q, n.x, n.z, 0.35), behind = distB(q, offT) > n.d + 0.5; if (user) return e < 0.35 && !behind ? 0 : n.w * 1.6; return n.w * Math.pow(e + (behind ? 0.25 : 0), 1.3) + (manOf(q) === n.m ? 0 : 0.06) + (B && B.sh === ball.shot && B.of[i] === n.m ? -0.12 : 0); }));
  let best = null, bc = 1e9; for (const P of PERM5) { let c = 0; for (let i = 0; i < 5; i++) c += cost[i][P[i]]; if (c < bc) { bc = c; best = P; } }
  return S.boxD = { sh: ball.shot, t, at: S.gameT, of: best.map(j => teams[offT][j]), rim };
}
function boxOut(p, offT, bx, lp) {
  if (teams[p.team].length < 5 || teams[offT].length < 5) return null;
  const B = boxDuty(p.team, offT, bx), m = B.of[p.idx], gx = ball.missed ? lp.x : B.rim.x, gz = ball.missed ? lp.z : 0, md = distB(m), pd = distB(p, offT), run = (m.vel.x * (gx - m.pos.x) + m.vel.z * (gz - m.pos.z)) / (hyp(gx - m.pos.x, gz - m.pos.z) || 1);
  // 他要衝的人站在外面沒有要進來：不用出去頂他，往籃下縮、幫忙收球，留意他突然衝進來
  if (md > 6.8 && run < 2.2) { p.boxing = null; const a = Math.atan2(p.pos.z - gz, p.pos.x - gx), R = p.role >= 3 ? 1.6 : 2.6, x = gx + Math.cos(a) * R, z = gz + Math.sin(a) * R; return pd > R + 0.5 ? { x, z, spd: 1, sprint: pd > R + 2.2, face: null } : null; }
  // 他已經在我和球中間：貼在背後擋不到。繞到球那一側去搶，不要跟著他跑
  const dx = gx - m.pos.x, dz = gz - m.pos.z, d = hyp(dx, dz) || 1, ahead = ((p.pos.x - m.pos.x) * dx + (p.pos.z - m.pos.z) * dz) / d;
  if (ahead < -0.25 && d > 0.8) { p.boxing = null; const sd = Math.sign((p.pos.x - m.pos.x) * -dz + (p.pos.z - m.pos.z) * dx) || 1; const k = Math.min(1.1, d * 0.7), x = m.pos.x + dx / d * k - dz / d * 0.7 * sd, z = m.pos.z + dz / d * k + dx / d * 0.7 * sd; return { x, z, spd: 1, sprint: true }; }
  p.boxing = m; const lead = clamp(run, 0, 4) * 0.22, k = Math.min(0.62 + lead, Math.max(0.35, d * 0.75)), tx = m.pos.x + dx / d * k, tz = m.pos.z + dz / d * k;
  return { x: tx, z: tz, spd: 1, sprint: hyp(tx - p.pos.x, tz - p.pos.z) > 0.9 };
}
// Commit once on release. If every big and every cutter aims for the
// same point, even a make leaves four bodies under the wrong basket.
// Keep a weak-side rebounder, an outlet and at least one safety. The
// team that attacks the glass can also pursue the long rebound.
function crashLanes(p,lp,ch,low){
  const sh=ball.shot,t=p.team;
  if(!sh || sh.team!==t || !sh.shooter || sh.kind==='ft' || sh.kind==='dunk' ||
     !S.fc || S.poss!==t || teams[t].length!==5 || ball.state!=='shot')return null;
  const s=S.attack[t],bx=BASKET_X*s;
  let plan=sh.crash;
  if(!plan){
    const strength=q=>hyp(q.pos.x-bx,q.pos.z)-.38*q.role+(downed(q)?16:0);
    const a=teams[t].filter(q=>q!==sh.shooter).sort((a,b)=>strength(a)-strength(b));
    if(a.length!==4)return null;
    const sign=a[1].pos.z>=a[0].pos.z?1:-1;
    plan=sh.crash={near:a[0],weak:a[1],wing:a[2],back:a[3],sign};
  }
  const passive=p===plan.back || p===plan.wing;
  // A long miss or a block can fall into the outlet's lap. Hand that
  // read back to the chasers; don't run past an available rebound.
  if(ball.missed && ch?.set.has(p) && (low || hyp(lp.x-bx,lp.z)>2.4) &&
     hyp(lp.x-p.pos.x,lp.z-p.pos.z)<2.1)return null;
  let x,z;
  if(passive){
    const deep=p===plan.back,glass=clubAI(t).glass;
    const side=plan.sign*(deep?1:-1);
    x=bx-s*(deep?14.2:glass?4.7:9.8);
    z=side*(deep?1.65:glass?2.4:3.1);
  }else{
    if(p!==plan.near && p!==plan.weak)return null;
    const weak=p===plan.weak,sd=weak?plan.sign:-plan.sign;
    // The ballistic landing estimate ignores the backboard. Until an
    // actual miss, don't run through the basket to follow that estimate.
    const end=ball.missed?lp.x:clamp(lp.x,bx-.75,bx+.75);
    x=end-s*(weak?.74:.26);
    z=(ball.missed?lp.z:clamp(lp.z,-.75,.75))+sd*(weak?.96:.32);
    const box=opp(p).find(o=>o.boxing===p && hyp(o.pos.x-p.pos.x,o.pos.z-p.pos.z)<1);
    if(box && !(p.beatBoxT>0)){z=box.pos.z+sd*.91;x=box.pos.x}
  }
  x=clamp(x,.6-HX,HX-.6);z=clamp(z,.6-HZ,HZ-.6);
  return {x,z,spd:1,sprint:hyp(x-p.pos.x,z-p.pos.z)>2,run:true};
}
// 搶籃板：防守方轉身用屁股把自己的人卡在外面；進攻方長人衝籃下
function reboundTarget(p, ch) {
  const offT = ball.lastTeam, bx = basketX(offT);
  const lp = ch ? ch.lp : ball.pos;
  const low = ball.missed && ball.pos.y < 2.6 && ball.vel.y < 0;
  if (p.team !== offT) {
    if (globalThis.OLDBOX) { const man = manOf(p); if (low && ch && ch.set.has(p) && hyp(lp.x - p.pos.x, lp.z - p.pos.z) < 1.8) { p.boxing = null; return null; } if (man && hyp(man.pos.x - bx, man.pos.z) < 6.8) { const dx = bx - man.pos.x, dz = -man.pos.z, d = hyp(dx, dz) || 1; p.boxing = man; const tx = man.pos.x + dx / d * 0.62, tz = man.pos.z + dz / d * 0.62; return { x: tx, z: tz, spd: 1, sprint: hyp(tx - p.pos.x, tz - p.pos.z) > 1.4 }; } return null; }
    if (low && ch && ch.set.has(p) && hyp(lp.x - p.pos.x, lp.z - p.pos.z) < 1.8) { p.boxing = null; return null; } // 球下來了，離得近就去搶
    return boxOut(p, offT, bx, lp);
  }
  const sh = ball.shot ? ball.shot.shooter : null;
  const lane=crashLanes(p,lp,ch,low);
  if(lane)return lane;
  if (p !== sh && (p.role >= (clubAI(p.team).glass ? 2 : 3) || hyp(p.pos.x - bx, p.pos.z) < (clubAI(p.team).glass ? 5.6 : 4.2))) {
    // 繞過卡位的人往落點擠
    const b = opp(p).find(o => o.boxing === p && hyp(o.pos.x - p.pos.x, o.pos.z - p.pos.z) < 1.0);
    let tx = lp.x, tz = lp.z;
    if (b && (p.beatBoxT || 0) <= 0) { const sd = p.pos.z > b.pos.z ? 1 : -1; tz = b.pos.z + sd * 0.9; tx = b.pos.x; }
    return { x: tx, z: tz, spd: 1, sprint: true };
  }
  return null;
}
// 電腦球員避免 3 秒：進攻時在禁區待超過 1.4 秒，不管原本要去哪裡，都先走到禁區外最近的地方
// 防守 3 秒：附近沒有人可以貼的時候，提早從最近的邊跨出禁區再回來，或是去貼住旁邊的進攻球員（貼著人就不算）
function keyExit(p) {
  const s = S.attack[1 - p.team]; if (S.phase !== 'live' || S.poss !== 1 - p.team || ball.state === 'shot' || ball.state === 'loose') { p.d3o = null; return null; }
  // 往哪邊出去、多早開始走，看的是半秒後會到的位置：正橫越禁區的人照現在的位置挑最近的邊會掉頭往回走，轉身那一下就來不及
  const x = p.pos.x, z = p.pos.z, inn = inKey(x, z, s), outX = s * (FT_X - 0.5), lz = clamp(z + p.vel.z * 0.45, -KEY_HALF, KEY_HALF), lx = x + p.vel.x * 0.45, eZ = KEY_HALF + 0.45 - Math.abs(lz), eX = Math.abs(outX - lx) + 0.3; let o = p.d3o;
  if (o && (S.gameT > o.until || (o.q ? !(p.dkeyT > 0) && S.gameT > o.t0 + 0.5 : !inn && hyp(o.x - x, o.z - z) < 0.35))) o = p.d3o = null;
  if (o && o.q) { const q = o.q, dx = x - q.pos.x, dz = z - q.pos.z, d = hyp(dx, dz) || 1; if (d > 3.8 || airborne(q) || (q === ball.holder && guardOf(q) !== p)) o = p.d3o = null; else { o.x = q.pos.x + q.vel.x * 0.3 + dx / d * 1.15; o.z = q.pos.z + q.vel.z * 0.3 + dz / d * 1.15; } }   // 選定了就走到底，不要左右搖擺
  // 走了一下還在原地：有人擋在前面（0.35 秒）、或怎麼都走不動（0.75 秒），兩個人頂著原地踏步的話會一直數到三秒。換一個方向。
  // 前面沒人就多等一下：從站著到走起來本來就要半秒，0.35 秒就換方向的話會一直在起步、哪邊都沒走成
  if (o && S.gameT - o.ct > (players.some(q => { if (q === p || q === o.q || !q.onCourt || !solid(q)) return false; const ex = q.pos.x - x, ez = q.pos.z - z, l = hyp(ex, ez), m = hyp(o.x - x, o.z - z) || 1; return l < 1 && ex * (o.x - x) + ez * (o.z - z) > 0.4 * l * m; }) ? 0.35 : 0.75)) { if (hyp(x - o.cx, z - o.cz) < 0.25 && !(o.q && hyp(o.x - x, o.z - z) < 0.5)) { p.d3bad = { a: Math.atan2(o.x - x, o.z - z), t: S.gameT }; o = p.d3o = null; } else { o.ct = S.gameT; o.cx = x; o.cz = z; } }
  if (!o) {
    if (!(p.dkeyT > clamp(2.2 - Math.min(eZ, eX) / 2.1, 0.6, 1.35))) return null;   // 站得越裡面越早開始往外走。從站著到走起來要半秒，方向也不一定一次就對，留一秒半的餘裕
    const side = lz < 0 ? -1 : 1, C = [{ x, z: side * (KEY_HALF + 0.45), d: eZ }, { x, z: -side * (KEY_HALF + 0.45), d: 2 * KEY_HALF + 0.9 - eZ }, { x: outX, z, d: eX }];
    for (const q of teams[1 - p.team]) { if (q === ball.holder && guardOf(q) !== p) continue; /* 不去貼持球的人：那等於包夾 */ const dx = x - q.pos.x - q.vel.x * 0.4, dz = z - q.pos.z - q.vel.z * 0.4, d = hyp(dx, dz) || 1; if (d < 3.4 && !airborne(q)) C.push({ x: q.pos.x + dx / d * 1.15, z: q.pos.z + dz / d * 1.15, d: Math.max(0.1, d - 1.35) + speedOf(q) * 0.25, q }); }
    for (const c of C) {   // 出去的路上一公尺半內站了別人（隊友也算）：這個方向比較不划算；剛剛走不動的方向也是
      const dx = c.x - x, dz = c.z - z, l = hyp(dx, dz) || 1; for (const q of players) { if (q === p || q === c.q || !q.onCourt || !solid(q)) continue; const ex = q.pos.x - x, ez = q.pos.z - z, t = (ex * dx + ez * dz) / l; if (t > 0 && t < Math.min(l, 1.5) && Math.abs(ex * dz - ez * dx) / l < 0.62) { c.d += 1.3; break; } }
      if (p.d3bad && S.gameT - p.d3bad.t < 1.5 && Math.abs(wrap(Math.atan2(dx, dz) - p.d3bad.a)) < 0.7) c.d += 3;
    }
    C.sort((a, b) => a.d - b.d); o = p.d3o = { ...C[0], t0: S.gameT, until: S.gameT + 2.4, ct: S.gameT, cx: x, cz: z };
  }
  const d = hyp(o.x - x, o.z - z); if (d > 0.2) p._arr = false; return { x: o.x, z: o.z, spd: 1, face: ball.holder || null, out: clamp(d / Math.max(0.3, 2.4 - p.dkeyT) + 0.6, 2.6, 5.2) };
}
// 最後一關：持球人身邊只留「守他的人」和「一個協防的人」，其他防守者不管哪條規則叫他過去，都要離球一段距離、待在自己的人旁邊。
// 站位規則有七八條（協防、輪轉、回防、區域、縮進禁區……），各自都有理由往球靠，加起來就變成每個人都去追球
function giveSpace(p, t) {
  const h = ball.holder; if (S.phase !== 'live' || !h || h.team === p.team || S.poss !== h.team || !S.fc || p.rimT > 0 || p.contestT > 0 || p.upAt > 0 || isUser(p)) return t;
  const zone = S.defense[p.team] === 'zone', prim = zone ? S.zoneBall : guardOf(h); if (p === prim || p === guardOf(h) && !zone) return t;
  // 協防的人只有在他真的往籃框攻、或已經到籃下時才可以靠過去；他在外圍運球時一樣保持距離
  { const d = distB(h) || 1, in_ = ((basketX(h.team) - h.pos.x) * h.vel.x - h.pos.z * h.vel.z) / d, hs = S.helpRot && S.helpRot[p.team]; if (p === soleHelper(h) && (in_ > 1.4 || d < 4.2 || hs && hs.handler === h && hs.helper === p)) return t; }
  { const C = S.cover && S.cover[p.team]; if (C && C.b === p && C.sc.handler === h && !C.k2 && S.gameT - C.t0 < 3.2) return t; }   // 正在延誤或沉退的長人
  const m = manOf(p), md = hyp(m.pos.x - h.pos.x, m.pos.z - h.pos.z), ring = clamp(1.7 + 0.40 * distB(h), 2.3, 3.8), R = zone ? ring : Math.min(ring, Math.max(1.3, md - 0.1)), far = (x, z) => hyp(x - h.pos.x, z - h.pos.z);
  if (far(t.x, t.z) >= R) return t;
  const bx = basketX(h.team); let ax, az;
  if (zone) { const Z = [[6.3, 2.0], [6.3, -2.0], [2.6, 4.4], [2.6, -4.4], [1.6, 0]][p.idx], w = toWorld(h.team, Z[0], Z[1]); ax = w.x; az = w.z + Math.sign(w.z || p.idx - 1.5) * 0.8; }
  else { ax = lerp(m.pos.x, bx, 0.16); az = m.pos.z * 0.84; }
  let x = t.x, z = t.z; for (let u = 0.2; u <= 1.001 && far(x, z) < R; u += 0.2) { x = lerp(t.x, ax, u); z = lerp(t.z, az, u); }
  const e = far(x, z); if (e < R) { const ux = e > 0.2 ? (x - h.pos.x) / e : 0, uz = e > 0.2 ? (z - h.pos.z) / e : (p.idx % 2 ? 1 : -1); x = h.pos.x + ux * R; z = h.pos.z + uz * R; }
  return { ...t, x: clamp(x, -HX + 0.5, HX - 0.5), z: clamp(z, -HZ + 0.5, HZ - 0.5) };
}
// On a made basket the next possession starts before the throw-in.
// Don't chase yesterday's mark to the baseline or send all five men
// through the centre circle. Fan out first, then pick up the runners.
function recoverLane(p){
  const t=p.team,o=1-t;
  if(S.poss!==o || t<0 || pressing(t) && pressPlan(t).up.includes(p))return null;
  const ph=S.phase,dead=ph==='dead' && S.next?.live && S.next.team===o;
  const inbound=ph==='inbound' && S.ib?.team===o && !S.ibFront;
  const h=ball.holder,s=S.attack[o];
  if(!dead && !inbound && !(ph==='live' && !S.fc && (h?.team===o ||
     ball.state==='pass' && ball.pass?.to?.team===o && !ball.pass.lob)))return null;
  const pos=dead?S.next:inbound?S.ib.spot:(h||ball).pos;
  if(pos.x*s> -1.9 || foulNow(t) || S.trap?.q===p)return null;
  const man=manOf(p);
  if(!man || man.pos.x*s>1.4 || S.back?.rim===p)return null;
  const at=p.pos.x*s;
  // Keep the floor balanced even when a defender is already back.
  // A fixed cutoff would send him back across midcourt as soon as he
  // reaches the spot. A lead pass to his man still needs a closeout.
  if(!dead && !inbound && ball.state==='pass' && ball.pass?.to===man &&
     ball.pass.tgt?.x*s>1.4)return null;
  let rank=0;
  for(const q of teams[t]){
    if(q===p)continue;
    if(q.pos.z<p.pos.z || q.pos.z===p.pos.z && q.idx<p.idx)rank++;
  }
  const lane=(rank-2)*2.6,defender=h===man || inbound && S.ib.receiver===man;
  const x=defender?1.6:Math.min(5.8,3.6+Math.max(0,man.pos.x*s)+.45*(p.role-2));
  const z=lerp(lane,clamp(man.pos.z+.24*man.vel.z,-5.6,5.6),smooth(-7,.6,at)*.55);
  const dist=hyp(x-at,z-p.pos.z);
  return {x:x*s,z,spd:1,sprint:dist>2.4,run:true,face:h || man};
}
function aiTarget(p, ch) {
  const reset=recoverLane(p);
  if(reset)return reset;
  if (S.trap && S.trap.q === p && ball.holder === S.trap.on) { const h = S.trap.on, w = trapSpot(h, guardOf(h) || p, p), d = hyp(w.x - p.pos.x, w.z - p.pos.z); return { x: w.x, z: w.z, spd: 1, sprint: d > 1.4, face: h, onb: d < 2.4 ? speedOf(h) : null }; }   // 包夾（10h_scout.js）
  { const h = ball.holder, C = h && h.action === 'pass' && h.passTo && h.team !== p.team && h.laneCut; if (C && C.q === p) return { ...besideLane(p, C, h.passTo.pos.x - h.pos.x, h.passTo.pos.z - h.pos.z), spd: 1, sprint: true, run: true, face: h }; }   // 看出他要傳到哪：先往球路上移（10j_passcut.js）
  { const C = ball.state === 'pass' && ball.pass && ball.pass.cut; if (C && C.q === p && !(C.jump && C.j)) return { ...besideLane(p, C, ball.vel.x, ball.vel.z), spd: 1, sprint: true, run: true, face: ball }; }   // 看到球要飛過去的地方，移過去攔
  { const H = ball.holder, C = ball.state === 'pass' && ball.pass ? ball.pass.cov : H && H.passTo && H.passKind === 'oop' ? H.lobCv : null; if (C && C.q === p && !C.j) return { x: C.x, z: C.z, spd: 1, sprint: true, run: true, face: ball.holder ? ball.holder.passTo : ball.pass.to }; }   // 去破壞高球（05_dunk_pass.js 的 lobGuard）
  // 正在協防切入的人、或對方起步上籃時負責封的人：先顧球，不去管防守三秒（那是在防持球的人，規則上不算）。
  // 原本只要在禁區站了一秒左右、身邊沒貼著人，就會被這裡叫去貼自己的人或走出禁區，而且一走就走到底——對方切進來時籃下的人正好在往外走
  const helping = helpStay(p);
  const ke = !helping && S.poss === 1 - p.team && !(ball.holder && guardOf(ball.holder) === p && hyp(ball.holder.pos.x - p.pos.x, ball.holder.pos.z - p.pos.z) < 2.2) ? keyExit(p) : (p.d3o = null); if (ke) return ke;
  const t = giveSpace(p, aiTarget0(p, ch));
  if (S.phase === 'live' && S.poss === p.team && ball.holder !== p && (p.keyT || 0) > 1.25 && !(ball.state === 'pass' && ball.pass && ball.pass.to === p)) {
    const s = S.attack[p.team];
    if (inKey(t.x, t.z, s) || inKey(p.pos.x, p.pos.z, s)) {
      const outZ = (p.pos.z < 0 ? -1 : 1) * (KEY_HALF + 0.6), outX = s * (FT_X - 0.6);
      const dz = Math.abs(outZ - p.pos.z), dx = Math.abs(outX - p.pos.x);
      return dz < dx ? { x: p.pos.x, z: outZ, spd: 1, sprint: (p.keyT || 0) > 1.6 } : { x: outX, z: p.pos.z, spd: 1, sprint: (p.keyT || 0) > 1.6 };
    }
  }
  return t;
}
// 快攻時他前面沒有人：沒有防守的人比他更靠近籃框，往籃框的路也是空的
function breakOpen(p) { const d = distB(p); return opp(p).every(o => downed(o) || distB(o, p.team) > d - 0.2) && rimOpen(p); }
// 正往對方籃框跑（快攻、切入）
function inStride(p) { const d = distB(p) || 1, br = !!(S.trans && S.trans.team === p.team) || !S.fc, v = Math.max(((basketX(p.team) - p.pos.x) * p.vel.x - p.pos.z * p.vel.z) / d, br ? p.vel.x * S.attack[p.team] : 0); return v > 2.6 && d > 2.2 && (!!(S.trans && S.trans.team === p.team) || !S.fc || p.cutting > 0 || v > 3.4); }
// 持球的人已經開始做傳球動作、要傳給自己防的人：防守好的人看得出來（每一次傳球只判斷一次）
function passRead(p) {
  const h = ball.holder; if (!h || h.team === p.team || h.action !== 'pass' || !h.passTo || h.passKind === 'oop' || h.passTo !== manOf(p)) { p.prd = null; return false; }
  if (!p.prd || p.prd.to !== h.passTo) p.prd = { to: h.passTo, ok: Math.random() < clamp(0.75 * p.def / (p.team === 1 ? D().react : 1), 0.2, 0.95) };
  return p.prd.ok && hyp(h.passTo.pos.x - p.pos.x, h.passTo.pos.z - p.pos.z) > 1.35;
}
const _ibB = V3();
// 去攔傳球的人站哪：球路旁邊半步、手伸得到的地方，不是整個人站到球路正中間（那樣球一定打到身體，等於每一球都被攔下來）
function besideLane(p, C, dx, dz) {
  if (globalThis.OLDLANE) return { x: C.x, z: C.z }; const l = hyp(dx, dz) || 1, ux = dx / l, uz = dz / l, lat = (p.pos.x - C.x) * uz - (p.pos.z - C.z) * ux, r = 0.47 * (p.scale || 1), sd = Math.sign(lat) || (p.idx % 2 ? 1 : -1), k = Math.abs(lat) < r ? lat : sd * r;   // 本來就站在球路上的人不用讓開
  return { x: C.x + uz * k, z: C.z - ux * k };
}
function aiTarget0(p, ch) {
  const ph = S.phase;
  if (['tipoff', 'break', 'over', 'title', 'intro', 'timeout', 'replay'].includes(ph)) return { x: p.pos.x, z: p.pos.z, spd: 0 };
  if (p.ftSpot && (ph === 'ft' || (ph === 'live' && ball.state === 'shot' && ball.shot && ball.shot.kind === 'ft' && ball.vel.y > 0))) return { x: p.ftSpot.x, z: p.ftSpot.z, spd: ph === 'ft' && S.ft && S.ft.shooter === p && S.ft.stage === 'setup' && hyp(p.pos.x - p.ftSpot.x, p.pos.z - p.ftSpot.z) > 5 ? 0.8 : 0.55, face: ball.holder || null };
  if (ph === 'inbound' && S.ib) {
    const ib = S.ib;
    if (p === ib.thrower && ib.step === 'fetch') { const d = hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z), B = ballAt(clamp(d / 5 - 0.1, 0, 0.8), _ibB); return { x: B.x, z: B.z, spd: 1, sprint: d > 4 }; }   // 往球會到的地方跑，不是跟在球後面追
    if (p === ib.thrower) {
      const mark=ib.stance;
      return {x:mark.x,z:mark.z,spd:hyp(mark.x-p.pos.x,mark.z-p.pos.z)>2.2?.95:.6};
    }
    // Once the pass leaves the sideline the cutter has to meet the
    // actual pass. Running on to the next playbook mark can carry the
    // chest across the flight just before the ball reaches the palms.
    if(ball.state==='pass' && ball.pass?.to===p && ball.pass.feet){
      const {x,z}=ball.pass.feet;
      return {x,z,spd:1,sprint:hyp(x-p.pos.x,z-p.pos.z)>1.5};
    }
    { const w = ibSpot(p); if (w) return w; }
    if (p === ib.receiver) {
      const r = ib.spot.clone().addScaledVector(ib.inward, 3.6); r.x = clamp(r.x, -HX + 1, HX - 1);
      if (Math.abs(ib.spot.x) > HX) r.z = ib.spot.z > 0 ? 3.5 : -3.5; else r.x += S.attack[p.team] * (S.ibFront ? 1.2 : -1.5);
      return { x: r.x, z: r.z, spd: 0.8 };
    }
  }
  { const h = ball.holder; if (h && h.passTo === p && h.passKind === 'oop' && h.lobPl && h.team === p.team) return { x: h.lobPl.x, z: h.lobPl.z, spd: 1, sprint: true }; }   // 隊友正要拋高球過來：先往起跳點跑
  { const h = ball.holder; if (h && h.passTo === p && h.action === 'pass' && h.passKind !== 'oop' && h.team === p.team && S.phase === 'live' && S.fc && !S.trans && !inStride(p) && !(p.cutting > 0) && !globalThis.NOMEET) {   // 球要傳給我：迎上去接，把守我的人擋在身後，不站在原地等球飛過來
    // A bounce around raised arms is aimed at the outside shoulder.
    // Meet that side before turning upcourt, or the ball runs behind
    // the cutter. Keep the running catch on a clear path to the rim.
    if (isUser(h) && !h.bounceLane && !globalThis.NORIM) { const w = catchIn(p, h); if (w) return w; }
    const g = guardOf(p), dx = h.pos.x - p.pos.x, dz = h.pos.z - p.pos.z, l = hyp(dx, dz) || 1; if (l > 3.2 && g && hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z) < 2.6) { const ex = g.pos.x - p.pos.x, ez = g.pos.z - p.pos.z, side = (ex * dz - ez * dx) / l > 0 ? -1 : 1; return { x: p.pos.x + dx / l * 1.5 + dz / l * side * 0.5, z: p.pos.z + dz / l * 1.5 - dx / l * side * 0.5, spd: 1, sprint: false, run: true, face: h }; } } }
  if (p.oop && ball.state === 'pass' && ball.pass && ball.pass.lob && ball.pass.to === p) return { x: p.oop.spot.x, z: p.oop.spot.z, spd: 1, sprint: true };
  if (ball.state === 'pass' && ball.pass && ball.pass.to === p && !ball.pass.lob && !ball.pass.feet && !ball.pass.outside && !globalThis.NORIM && isUser(ball.pass.from) && distB(p) < 4.6 && rimFront(p) > 1.2) { const w = catchIn(p, ball); if (w) return w; }   // 邊接邊往籃框去
  { const h = ball.holder; if (!globalThis.NOSTRIDE && ph === 'live' && h && h.passTo === p && h.action === 'pass' && h.passKind !== 'oop' && h.team === p.team && (S.trans && S.trans.team === p.team || !S.fc) && inStride(p)) { const v = speedOf(p) || 1, d = distB(p) || 1, k = distB(p) < 11 && breakOpen(p) ? .45 : .12, ux = lerp(p.vel.x / v, (basketX(p.team) - p.pos.x) / d, k), uz = lerp(p.vel.z / v, -p.pos.z / d, k), n = hyp(ux, uz) || 1; return { x: clamp(p.pos.x + ux / n * 5, -HX + 1.6, HX - 1.6), z: clamp(p.pos.z + uz / n * 5, -HZ + 0.8, HZ - 0.8), spd: 1, sprint: true, run: true }; } }   // 快攻：球要傳過來了，照跑不減速；前面沒有人就順便往籃下彎
  // 正在往前跑的人接球：邊跑邊接，不要在接球點停下來（原本快到接球點就一路減速，快攻傳出去等於自己踩煞車）
  if (!globalThis.NOSTRIDE && ph === 'live' && ball.state === 'pass' && ball.pass && ball.pass.to === p && !ball.pass.lob && !ball.pass.feet && !ball.pass.outside && ball.pass.tgt && inStride(p)) { const g2 = ball.pass.tgt, v = speedOf(p) || 1, l = hyp(g2.x - p.pos.x, g2.z - p.pos.z), k = clamp(l / 3, 0.15, 1), ux = lerp(p.vel.x / v, (g2.x - p.pos.x) / (l || 1), k), uz = lerp(p.vel.z / v, (g2.z - p.pos.z) / (l || 1), k), n = hyp(ux, uz) || 1; if (ux * p.vel.x + uz * p.vel.z > 0) return { x: clamp(p.pos.x + ux / n * 5, -HX + 1, HX - 1), z: clamp(p.pos.z + uz / n * 5, -HZ + 0.8, HZ - 0.8), spd: 1, sprint: true, run: true }; }
  if (ball.state === 'pass' && ball.pass && ball.pass.to === p) { const g2 = ball.pass.feet || ball.pass.tgt; if (g2) return { x: g2.x, z: g2.z, spd: 1, sprint: hyp(g2.x - p.pos.x, g2.z - p.pos.z) > 1.5 }; return { x: p.pos.x + (ball.pos.x - p.pos.x) * 0.15, z: p.pos.z + (ball.pos.z - p.pos.z) * 0.15, spd: 0.5 }; } // 接球的人跑到球會到的位置
  // The tip is aimed in front of the guard. Running to its first
  // airborne intercept point would put his chest in the catch pocket.
  const tip=S.tip;
  if(S.poss<0 && tip?.res && ball.state==='loose' && ball.freeT<tip.until && p.idx!==4){
    // Whoever got to the landing spot first can plant and meet it.
    // A defender already in the lane must not run past the ball.
    if(p.team===tip.win && p.idx===tip.to ||
       hyp(p.pos.x-tip.x,p.pos.z-tip.z)<.55)return {x:tip.x,z:tip.z,spd:.6};
  }
  if (reboundPhase()) { const rt = reboundTarget(p, ch); if (rt) return rt; }
  if ((ball.state === 'loose' || (ball.state === 'shot' && ball.shot && ball.shot.t > 0.3)) && ch && ch.set.has(p)) {
    const t = ch.at && ch.at.get(p) || (ball.pos.y < 1.2 ? ball.pos : ch.lp);
    return { x: clamp(t.x, -HX + 0.2, HX - 0.2), z: clamp(t.z, -HZ + 0.2, HZ - 0.2), spd: 1, sprint: true, chase: ch.at && ch.at.get(p) && S.phase === 'live' && S.poss >= 0 ? t.t : null };
  }
  // 跳球還沒分出球權時，外圍球員先沿兩側展開，避免十人同時穿越中圈。
  if (S.poss < 0 && ball.state === 'loose' && Math.abs(ball.pos.x) < 3 && !ball.missed) {
    const side = Math.sign(p.pos.z) || (p.idx % 2 ? 1 : -1);
    return { x: p.pos.x - S.attack[p.team]*.6, z: side * (p.idx === 4 ? 1.4 : 3.8), spd: .65 };
  }
  { const gb = getBack(p); if (gb) return gb; }   // 自己隊出手：兩個外圍的人先往回退
  { const w = breakPress(p); if (w) return { x: w.x, z: w.z, spd: 1, sprint: hyp(w.x - p.pos.x, w.z - p.pos.z) > 1.6 }; }
  if (S.poss === p.team) {
    const w = !(p.keyT > 1.6) && ball.holder && rimSpot(p, ball.holder) || (bookOf(p) && ball.holder !== p && !(p.keyT > 1.2) ? offenseSpot(p) : ballRoom(p, spreadSpot(p, offenseSpot(p))));
    const back = p.pos.x * S.attack[p.team] < 0, fb = S.trans && S.trans.team === p.team;
    return { x: w.x, z: w.z, spd: back || fb || p.cutting > 0 || p.vcutT > 0 || w.run ? 1 : 0.8, sprint: back || fb || p.cutting > 0 || !!w.run };
  }
  if (S.poss < 0) { const d = defenseSpot(p); return { x: d.x, z: d.z, spd: 1 }; }
  // 補防衝出去封：快到時放慢、手舉高
  // 球正傳向自己防的人、而自己離他還有一段（弱側縮進去的人、剛協防完的人）：球一離手就撲，不等他接到。等接到才動的話他已經出手了
  { const c = closeOut(p); if (c) return c; }
  // 傳球的起手動作也看得出來（passRead）：球還沒離手，腳步就先往自己的人那邊移
  const early = ph === 'live' && S.poss === 1 - p.team && globalThis.NOEARLY == null && passRead(p), toMine = early || ph === 'live' && S.poss === 1 - p.team && ball.state === 'pass' && ball.pass && !ball.pass.lob && ball.pass.to === manOf(p) && hyp(ball.pass.to.pos.x - p.pos.x, ball.pass.to.pos.z - p.pos.z) > (globalThis.NOEARLY == null ? 1.35 : 1.8);
  if ((p.closeT > 0 || toMine) && (S.fc || pressing(p.team) && pressPlan(p.team).up.includes(p) || distB(manOf(p)) < 11)) {   // 對方還在自己後場傳球（守下籃板後的第一傳）：不用衝到那麼遠去撲，照樣往回退
    const man = manOf(p), bx = basketX(man.team);
    const dx = bx - man.pos.x, dz = -man.pos.z, dd = hyp(dx, dz) || 1, tx = man.pos.x + dx / dd * 0.9, tz = man.pos.z + dz / dd * 0.9;
    const gap = hyp(tx - p.pos.x, tz - p.pos.z);
    const W = lineD(p.team); return { x: tx, z: tz, spd: gap < 1.6 - 0.6 * W ? 0.45 + 0.2 * W : 1, sprint: gap > 2.2 - 0.9 * W, face: man };
  }
  // 對方快攻：先退回來再說（10e_rotate.js）。放在撲防後面：球傳給自己防的人就出去撲，籃下換下一個離得最近的人守
  { const tb = transSpot(p); if (tb) return tb; }
  // 回防結束之後、自己防的人還沒過半場時，最後面的人先在罰球線內側多留一下（10d_spacing.js）
  const safety=transitionSafety(p,ball.holder);
  if(safety)return safety;
  let d = defenseSpot(p);
  const fbk = S.trans && S.trans.team !== p.team, sw = p.swAt != null && S.gameT - p.swAt < 2.2;   // sw：剛跟玩家換防（userSwitch）——用跑的去找新的對位，不要在持球人旁邊慢慢滑過去
  const far = hyp(d.x - p.pos.x, d.z - p.pos.z) > (ball.holder && guardOf(ball.holder) === p ? 1.8 : fbk || sw ? 1.5 : 4);
  return { x: d.x, z: d.z, spd: 1, sprint: far || !!d.run, run: !!d.run || !!d.jog, face: d.face, onb: d.onb };
}
// 我現在起手投，球離手那一刻（大約半秒後）防守的人會離我多遠。只看當下的距離會以為自己有空檔，其實人已經在撲過來了
function roomAtRelease(p, wind = 0.5) {
  let first = 9; for (const q of opp(p)) { if (downed(q)) continue; first = Math.min(first, eta(q, p.pos.x, p.pos.z, 0.7)); }
  if (globalThis.OLDDEF === p.team || globalThis.OLDDEF === 2) return clamp(1.5 + (first - wind) * 3.2, 0.5, 2.9);
  return clamp(-0.24 + 1.2 * Math.min(first, 1.2) + 0.55 * Math.min(nearestOpp(p)[1], 4), 0.5, 3.1);   // 用 780 次實際出手校正（test/calibrate.py）：原本的算法平均高估半公尺，常把有人守的球當成空檔
}
// 傳給 t 之後他出手的期望得分：算進球飛過去的時間，以及防守的人補到他面前要多久
function mateChance(p, t) {
  const td = distB(t), t3 = isThreeSpot(t.pos.x, t.pos.z, t.team), fly = hyp(t.pos.x - p.pos.x, t.pos.z - p.pos.z) / 11 + (td < 2.5 ? 0.35 : 0.6);
  let first = 9; for (const q of opp(p)) { if (downed(q)) continue; first = Math.min(first, eta(q, t.pos.x, t.pos.z, 0.7)); }
  // 接球投：用 400 次實際傳球後的出手校正。原本低估了將近 0.8 公尺，隊友有空也不傳
  const room = td < 2.5 || globalThis.OLDDEF === p.team || globalThis.OLDDEF === 2 ? clamp(1.5 + (first - fly) * 3.2, 0.5, 2.9) : clamp(1.73 + 1.38 * Math.min(first, 1.5) - (fly - 0.6) - 0.15 * Math.min(nearestOpp(t)[1], 5), 0.5, 3.1); return shotProb(t, td, room, t3, td < 2.5 ? 'layup' : 'jump') * (t3 ? 3 : 2);
}
// 要出手了：旁邊有人的話，跟每個隊友的機會比一比。隊友明顯比較好、傳球路線又乾淨就傳，不硬投。
// 時間快到、剛傳過來的球、已經很空的時候都不用想，直接投
// 測試用：window.OLDAI＝哪一隊用舊的判斷（test 裡讓新舊對打比勝負）
const smart = p => globalThis.OLDAI !== p.team;
function shootOrShare(p, read, shotValue) {
  if (!smart(p)) return startShot(p);
  const [, cd] = nearestOpp(p), d = distB(p);
  if ((!read && (p.A.bl.fly || cd > 2.2)) || S.shotClock < 3 || S.clock < 3 || p.holdT < 0.22) return startShot(p,read);
  const three = isThreeSpot(p.pos.x, p.pos.z, p.team), going = (basketX(p.team) - p.pos.x) * p.vel.x - p.pos.z * p.vel.z > 1.6 * d, kind = !read && (d < 5.7 && going || d < 1.9) ? 'layup' : 'jump';
  // Keep the same release window, including separation on a fade.
  const mine = shotValue ?? shotProb(p, d, kind === 'jump' ? roomAtRelease(p) : contest(p)[1], three, kind) * (three ? 3 : 2);
  let best = null, bv = mine + (p.pass > 1.12 ? 0.10 : 0.18) + (p.slash ? 0.05 : 0) - (clubAI(p.team).pass || 0) * 1.3;
  for (const t of teams[p.team]) { if (t === p || !inFront(t.team, t.pos.x) || airborne(t) || t.action || !canFeed(p, t) || hyp(t.pos.x - p.pos.x, t.pos.z - p.pos.z) > 11) continue; const v = mateChance(p, t); if (v > bv) { bv = v; best = t; } }
  if (best && S.gameT - (S.shareT || -9) > 0.9) { S.shareT = S.gameT; p.post = null; return doPass(p, best); }
  return startShot(p,read);
}
// Read the guard at the gather, before committing to a layup. A soft
// drop leaves braking room. A close-out over the shooting shoulder
// calls for separation, provided the shooter has already slowed down.
function midrangeRead(p,guard,gap,d,bx) {
  if (!smart(p) || S.phase!=='live' || d<=1.9 || d>=6.8 || !guard || downed(guard) ||
      airborne(guard) || p.post || p.wantStep || p.sbShot || p.forceJS || p.forceLU ||
      p.forceDK || p.forceStyle || p.lastMove==='spin' && p.lastMoveT>0) return;
  const x=(bx-p.pos.x)/d, z=-p.pos.z/d;
  const dx=guard.pos.x-p.pos.x,dz=guard.pos.z-p.pos.z;
  if(dx*x+dz*z<.45*gap)return; // trailers cannot take away the lane
  const u=dx+.24*guard.vel.x, w=dz+.24*guard.vel.z;
  const front=u*x+w*z, side=Math.abs(u*z-w*x);
  if(front<.35 || front>d+.4 || side>1.25)return;
  const speed2=p.vel.x*p.vel.x+p.vel.z*p.vel.z,toward=p.vel.x*x+p.vel.z*z;
  if(speed2<2.1**2 && toward<1.25 && gap<2.3 && u*u+w*w<1.52**2 &&
     Math.abs(p.pos.x-.85*x)<HX-.4 && Math.abs(p.pos.z-.85*z)<HZ-.4)return 'fade';
  if(p.drib && d>(p.slash || p.floatSk>1 ? 5.25 : 3.85) && gap>1.35 &&
     toward>1.5 && toward*toward>.48*speed2 && front>1.2)return 'pull';
}
// 切入路線上（自己到籃框，左右各 1.2 公尺）有幾個防守者站得住；正在貼身防我的那個不算
function laneCrowd(p) {
  const bx = basketX(p.team), dx = bx - p.pos.x, dz = -p.pos.z, L = hyp(dx, dz) || 1, near = nearestOpp(p)[0]; let n = 0;
  for (const q of opp(p)) { if (q === near || downed(q)) continue; const ex = q.pos.x - p.pos.x, ez = q.pos.z - p.pos.z, t = (ex * dx + ez * dz) / L; if (t > 0.4 && t < L + 0.6 && Math.abs(ex * dz - ez * dx) / L < 1.2) n++; }
  return n;
}
function aiHandler(p, dt) {
  p.decT -= dt;
  const bx = basketX(p.team), s = S.attack[p.team];
  const back = p.pos.x * s < 0.5;
  if (!p.drive) p.drive = { x: p.pos.x, z: p.pos.z };
  if (S.phase !== 'live' || p.action || airborne(p) || p.mv || p.moveOn > 0 || p.queue || p.appr) return p.drive;
  if ((p.backT || 0) > 3.6) { p.post = null; startShot(p); return p.drive; } // 快到 5 秒背身運球就出手
  if ((p.keyT || 0) > 2.3) { p.post = null; startShot(p); return p.drive; } // 拿球在禁區快 3 秒：直接出手
  if (p.decT > 0) return p.drive;
  p.decT = rand(0.18, 0.32);
  const d = distB(p);
  const [nd, cd] = nearestOpp(p);
  const three = isThreeSpot(p.pos.x, p.pos.z, p.team);
  if (!p.drib && S.gameT - (p.fakeT || -9) < 1.35 && d < 3.5 && nd && (airborne(nd) || nd.landT > 0 || cd > 1.0)) { p.wantStep = true; startShot(p); p.wantStep = false; return p.drive; } // 對方被騙起來：跨一步從旁邊放進
  if (p.pumpT > 0) return p.drive;
  // 前面沒人擋（快攻跑在最前面、把防守的人甩在身後、或接到球時面前是空的）：自己攻到底——不分球、不試探、不背框、不等隊友來擋，到距離就起步上籃或灌籃。
  // 原本只看「身邊有幾個防守者」和「跳投的期望得分」，被人從後面追的空籃也會被當成被包夾而往後傳
  if (!p.post && d < 20 && rimOpen(p)) {   // 不管快攻狀態還在不在（它只維持 4.5 秒，跑全場常常不夠）
    const toward = (p.vel.x * (bx - p.pos.x) - p.vel.z * p.pos.z) / (d || 1);
    if (p.holdT > 0.1 && (d < 2.6 || (d < 4.9 && toward > 1.8))) { startShot(p); return p.drive; }
    p.plan = { k: 'drive', t: 1.2, sp: true }; p.burstT = Math.max(p.burstT || 0, 0.3); p.drive = { x: bx - s * 1.0, z: p.pos.z * 0.25, sprint: true, spd: 1 }; return p.drive;
  }
  // 到收球完成時再看一次補防，空籃仍優先走上面的切入路線。
  if (p.setCatch != null && p.setCatch === p.catchT && p.holdT < .46 &&
      !p.drib && !p.post && !back && cd > 2 && d < 8.6 &&
      shotProb(p,d,cd,three,'jump') * (three ? 3 : 2) >= 1.05) {
    startShot(p); return p.drive;
  }
  if (back) { const q = beatTrap(p); if (q) { doPass(p, q); return p.drive; } }
  if (!back && fresh3(p.team) && !p.post && nd && nd.slowT > 0.18 && cd < 1.9 && d > 3 && p.drib && S.shotClock > 2.5) { p.plan = { k: 'drive', t: 1.0, sp: true }; p.burstT = Math.max(p.burstT || 0, 0.3); if (d > 4) return attack(p, bx); }   // 防我的人剛撲空、伸手沒抄到：趁他失去重心馬上切
  if (!back && lastShot(p.team) && !p.post && d > 5 && globalThis.NOBOOK !== p.team && globalThis.NOBOOK !== 2) { const w = toWorld(p.team, 9.6, clamp(p.pos.z, -2.5, 2.5)); p.plan = null; p.drive = { x: w.x + Math.sin(S.gameT * 1.3) * 0.5, z: w.z + Math.sin(S.gameT * 0.9 + p.num) * 1.2, spd: 0.4 }; return p.drive; }   // 磨到剩八秒再打
  if (!back && !p.post && d > 4.5 && p.role < 3 && !rimOpen(p) && feedPost(p.team, p)) return p.drive;
  if (!back && !p.post && d > 4.5 && starOf(p.team) && !rimOpen(p)) {
    if (feedStar(p.team, p)) return p.drive;
    const q = starOf(p.team), F = S.star[p.team];   // 還沒交到王牌手上：往他那邊帶、等他甩開，不急著自己打
    if (q !== p && F.go && !F.n && p.holdT < 3.2 && lateGame(p.team).eff > 11 && !(S.trans && S.trans.team === p.team)) { const gx = q.pos.x - p.pos.x, gz = q.pos.z - p.pos.z, g = hyp(gx, gz) || 1, k = clamp((g - 4.2) / g, 0, 1); p.plan = null; p.drive = { x: p.pos.x + gx * k, z: p.pos.z + gz * k, spd: 0.55 }; return p.drive; }
  }
  if (!back && !p.post && clubAI(p.team).pass) { const q = swingTo(p, d, cd, three); if (q) { doPass(p, q); return p.drive; } }
  if (!back && bookOn(p.team)) { const r = bookHandler(p, d, cd, three); if (r) return r; }
  if (!back && !p.post && useBook(p.team)) { const r = freeRead(p, d, cd, three); if (r) return r; }
  // 三威脅：在外圍接到球、有人貼著，不急著下球，先面對籃框站好，用試探步看他怎麼反應
  if (p.triT > 0) { p.drive = { x: p.pos.x, z: p.pos.z }; if (!p.drib && cd < 1.9 && p.holdT > 0.25 && Math.random() < 0.45 && jabStep(p)) { if (nd.biteT > 0) { p.triT = 0.3; p.plan = { k: 'drive', t: 1.3, sp: true }; } return p.drive; }
    // 偶爾做個傳球假動作：把防守者的重心帶過去，再從另一邊下球
    if (cd < 2.4 && p.holdT > 0.35 && S.shotClock > 6 && S.gameT - (p.pfT || -9) > 6 && Math.random() < 0.2) { const m = teams[p.team].filter(q => q !== p && q.onCourt !== false && hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < 9).sort((a, b) => Math.abs(wrap(dirTo(p, a.pos.x, a.pos.z) - p.facing)) - Math.abs(wrap(dirTo(p, b.pos.x, b.pos.z) - p.facing)))[0]; if (m && passFake(p, m)) { if (nd.biteT > 0) { p.triT = 0.35; p.plan = { k: 'drive', t: 1.3, sp: true }; } return p.drive; } } }
  // 投籃假動作：防守者衝過來補防時，舉球假投（真人動作），防守者有機會被騙跳起來
  if (!back && !p.post && nd && !airborne(nd) && cd < 1.7 && cd > (d < 3.3 ? 0.4 : 0.6) && ((hyp(nd.vel.x, nd.vel.z) > 2.2 && (three || d < 6.5) || d < 3.3) && !p.drib || d < 3.1 && p.role >= 1 && cd < 1.2 && p.holdT > 0.35) && (p.pumpCD || 0) <= 0 && S.shotClock > 4 && Math.random() < 0.3 * clamp(p.bag.pump, .5, 1.9) + (isUser(nd) ? 0.5 * ((scMem(nd).df.j || 0) / (scSum(scMem(nd).df) + 4)) : 0)) {
    p.pumpT = 0.6; p.pumpCD = 5; p.drive = { x: p.pos.x, z: p.pos.z }; pumpFake(p); if (Math.random() < 0.45 && canAct(nd)) { nd.contestT = 0.18; nd.contestOf = p; }
    return p.drive;
  }
  if (!back && S.shotClock < 2.2) { startShot(p); return p.drive; }
  { const o = S.off && S.off[p.team]; if (o && !back && !p.post && d > 6 && S.shotClock > 7 && cd > 0.75 && (o.stage === 'set' || (o.stage === 'run' && o.t < 0.8))) { p.drive = { x: p.pos.x + Math.sin(S.gameT * 1.7) * 0.3, z: p.pos.z + Math.sin(S.gameT * 2.3 + p.num) * 0.5, spd: 0.3 }; return p.drive; } } // 射手正在繞掩護：先控球等他出來
  { const c = S.screen[p.team]; if (c && c.handler === p && !back && S.shotClock > 6 && !p.post) { // 隊友正在過來擋：先在原地運球等他站好，再貼著他的肩膀切過去
    if (c.stage === 'set' && c.t < 2.4 && !(cd > 2.6 && three)) { const w = 0.5 * Math.sin(S.gameT * 2.1 + p.num); p.drive = { x: p.pos.x + (c.ox || 0) * -0.7 + w * 0.3, z: p.pos.z + (c.oz || 0) * -0.7 + w, spd: 0.32 }; return p.drive; }
    if (c.stage === 'hold' && c.t > 0.12) { const q = c.screener, past = (q.pos.x - p.pos.x) * (c.ox || 0) + (q.pos.z - p.pos.z) * (c.oz || 0) < -0.35; c.used = true; p.plan = { k: 'drive', t: 1.6, sp: true }; p.burstT = Math.max(p.burstT || 0, 0.3); p.drive = past ? { x: bx - s * 1.0, z: p.pos.z * 0.25, sprint: true, spd: 1 } : { x: q.pos.x + (c.ox || 0) * 1.0 + (bx - q.pos.x) * 0.06, z: q.pos.z + (c.oz || 0) * 1.0, sprint: true, spd: 1 }; if (!past) return p.drive; }
  } }
  if (!back && d < 2.5 && p.holdT > 0.12) {   // 人在籃下
    // 身邊 1.5 公尺內的防守者。自己正在跑（快攻、切入）時，從後面追上來的不算——他們擋不到，為了他們往後傳反而把空籃送掉
    const tbx = (bx - p.pos.x) / (d || 1), tbz = -p.pos.z / (d || 1), going = speedOf(p) > 2;
    const tight = opp(p).filter(o => !downed(o) && hyp(o.pos.x - p.pos.x, o.pos.z - p.pos.z) < 1.5 && (!going || (o.pos.x - p.pos.x) * tbx + (o.pos.z - p.pos.z) * tbz > -0.3)).length;
    if (tight >= 2 && S.shotClock > 2.6 && (p.keyT || 0) < 1.9 && p.holdT < 2.2) {   // 被兩個以上的人圍住：外面有人空檔就傳出去，不硬投
      const out = teams[p.team].filter(t => t !== p && nearestOpp(t)[1] > 2.2 && canFeed(p, t)).sort((a, b) => nearestOpp(b)[1] - nearestOpp(a)[1])[0];
      if (out) { doPass(p, out); return p.drive; }
    }
    if (p.holdT > 0.3 || tight === 0) { shootOrShare(p); return p.drive; }   // 身邊沒人：接到就放進去，不要等人圍上來
  }
  if (back) { const w = toWorld(p.team, 7.8, clamp(p.pos.z * 0.6, -3.5, 3.5)), rush = lateGame(p.team).hurry || clubAI(p.team).tempo < 0.9 || clubAI(p.team).run || S.bcT > 4 || (S.trans && S.trans.team === p.team) || S.shotClock < 15; p.plan = null; p.drive = { x: w.x, z: w.z, sprint: rush, spd: rush ? 1 : 0.86 }; return p.drive; }
  if (!p.post && p.role >= 3 && d < (S.gameT - (p.postUp ?? -9) < 3 ? 5.6 : 4.6) && p.holdT < 0.8 && Math.random() < (p.postA > 1.2 || S.gameT - (p.postUp ?? -9) < 3 ? 0.9 : p.three > 1.1 ? 0.25 : 0.6)) enterPost(p);
  if (p.post) {
    const doubled = opp(p).filter(o => hyp(o.pos.x - p.pos.x, o.pos.z - p.pos.z) < 2.0).length >= 2;
    if ((doubled && p.post.t > 0.6) || p.post.t > p.post.dur || p.holdT > 6) { // 真的背著人頂了一陣子才做決定
      if (doubled) {
        let best = null, bd = 0; for (const t of teams[p.team]) { if (t === p) continue; const od = nearestOpp(t)[1]; if (od > bd && canFeed(p, t)) { bd = od; best = t; } }
        if (best) { p.post = null; doPass(p, best); return p.drive; }
      }
      const g = p.bag, near = d < 4.4 ? 1 : 0, w = [g.hook * near * 1.1, g.turn, g.shake * .55, g.drop * .6 * near, .35]; let r = Math.random() * (w[0] + w[1] + w[2] + w[3] + w[4]), k = 0; while (k < 4 && (r -= w[k]) > 0) k++;   // 低位的選擇：小勾射、翻身後仰、夢幻轉身、轉身強攻、傳回去重來
      if (k < 2) { p.postPick = k ? 'turn' : 'hook'; shootOrShare(p); return p.drive; }
      if (k < 4) { dreamShake(p); if (k === 3) p.plan = { k: 'drive', t: 1.1, sp: true }; return p.drive; }
      p.post = null;
    } else { p.drive = { x: basketX(p.team) - S.attack[p.team] * 1.2, z: p.pos.z * 0.6 }; return p.drive; }
  }
  // 快攻：前面的防守人比我們少就直接殺籃框；有隊友跑在前面而且空檔就往前傳
  if (S.trans && S.trans.team === p.team) {
    const ahead = q2 => (basketX(p.team) - q2.pos.x) * s < (bx - p.pos.x) * s;
    const defAhead = opp(p).filter(ahead).length, mates = teams[p.team].filter(t => t !== p && ahead(t));
    const lead = mates.filter(t => nearestOpp(t)[1] > 2.0 && distB(t) < distB(p) - 3 && laneClear(p, t)).sort((a, b) => distB(a) - distB(b))[0];
    if (lead && Math.random() < 0.45) { doPass(p, lead, 14); return p.drive; }
    if (defAhead <= mates.length) { p.drive = { x: bx - s * 1.0, z: p.pos.z * 0.3, sprint: true }; return p.drive; }
  }
  // 切入分球：殺進禁區引來第二個防守者，就分給外線空檔的人
  if (d < 8.8 && p.holdT > 0.2) {
    const tbx = (bx - p.pos.x) / (d || 1), tbz = -p.pos.z / (d || 1), going = speedOf(p) > 2;
    const near = opp(p).filter(o => { const ex = o.pos.x - p.pos.x, ez = o.pos.z - p.pos.z; return hyp(ex, ez) < 1.9 && (!going || ex * tbx + ez * tbz > -0.3); }).length;   // 正在往前衝的時候，在身後追的人不算
    if (near >= 2 && S.shotClock > 2.6) {
      const kick = teams[p.team].filter(t => t !== p && nearestOpp(t)[1] > 2.2 && canFeed(p, t)).sort((a, b) => (isThreeSpot(b.pos.x, b.pos.z, b.team) - isThreeSpot(a.pos.x, a.pos.z, a.team)) || (nearestOpp(b)[1] - nearestOpp(a)[1]))[0];
      if (kick) { doPass(p, kick); return p.drive; }
    }
  }
  // 用「期望得分」決定出手：空檔三分 > 籃下 > 空檔中距離；時間越少要求越低
  const cdR = smart(p) ? Math.min(cd + 0.4, roomAtRelease(p)) : cd, q = shotProb(p, d, cdR, three, 'jump'), ev = q * (three ? 3 : 2), setT = 24 - S.shotClock, late = S.shotClock < 8, run2 = S.screen[p.team] || (S.off && S.off[p.team]), brk = S.trans && S.trans.team === p.team, thr = (late ? 0.66 : brk ? 1.1 : setT < 5 ? 1.36 : setT < 9 ? 1.2 : setT < 13 ? 1.08 : 0.97) - (three ? 0.09 : 0) + (run2 && !late ? 0.06 : 0); // 前幾秒先跑戰術，除非真的大空檔；時間越少標準越低
  const read = midrangeRead(p,nd,cd,d,bx);
  // A marked fade used to require an open shot first. Account for the
  // same tight-contest bonus as releaseShot, still comparing teammates.
  const fade = read==='fade', value = fade ? (q + (cdR<1.4 ? .06 : -.04)) * (three ? 3 : 2) : ev;
  if (!useBook(p.team) && d < 8.9 && p.holdT > 0.18 && (fade || cd > (three ? 1.15 : 1.0)) && value > thr - (p.openT > 0 ? .15 : 0) &&
      Math.random() < (!p.drib && p.holdT < 1.0 && cd > 2.0 ? 0.92 : (cd > 1.8 ? 0.62 : 0.4) * (three ? 1.3 : 0.9) * (setT < 9 && !brk ? 0.6 : 1))) {
    shootOrShare(p,read,read ? value : undefined); return p.drive;
  }
  if (late && d < 7.8 && cd > 0.9 && Math.random() < 0.25) { startShot(p); return p.drive; }
  // 被貼身防守時用運球招式
  if (cd < 1.75 && p.drib && p.moveCD <= 0 && !p.mv && Math.random() < 0.22 * p.handle * p.bag.rate) { dribbleRead(p, nd, cd, d); return p.drive; }
  for (const t of teams[p.team]) if (t !== p && lobOK(p, t) && Math.random() < (p.pass > 1.15 ? 0.2 : 0.13)) { p.wantLob = true; doPass(p, t); return p.drive; } // 空中接力
  { const c = S.screen[p.team], o = S.off && S.off[p.team], q = c && (c.stage === 'roll' || c.stage === 'pop') ? c.screener : o && (o.stage === 'show' || (o.stage === 'run' && o.t > 0.8)) ? o.run : null; if (q && q !== p && canFeed(p, q)) { const od = nearestOpp(q)[1], dq = distB(q), t3 = isThreeSpot(q.pos.x, q.pos.z, q.team); if ((dq < 3.2 && od > 1.0) || (t3 && od > 1.7 && q.three > 0.95) || (dq < 5 && od > 1.8)) { if (Math.random() < 0.4) { doPass(p, q); return p.drive; } } } } // 擋拆後切入／外彈、繞掩護出來的射手有空檔就給
  // 低位戰術：把球餵給低位
  if (S.play[p.team] === 'post' && setT > 2) { const c = teams[p.team].find(t => t.role >= 3 && t !== p && distB(t) < 4.4); if (c && p.holdT > 0.7 && nearestOpp(c)[1] > 0.7 && canFeed(p, c) && Math.random() < 0.5) { doPass(p, c); return p.drive; } }
  let best = null, bq = -1; for (const t of teams[p.team]) { if (t === p || (S.fc && !inFront(t.team, t.pos.x))) continue; const od = nearestOpp(t)[1], td = distB(t), t3 = isThreeSpot(t.pos.x, t.pos.z, t.team), tq = smart(p) ? mateChance(p, t) + Math.min(od, 3) * 0.05 : shotProb(t, td, od, t3, 'jump') * (t3 ? 3 : 2) + (td < 2.5 && od > 1.2 ? 0.45 : 0) + Math.min(od, 3) * 0.05; if (tq > bq && canFeed(p, t)) { bq = tq; best = t; } }
  // 被貼著、站著找人傳的時候，偶爾先往另一個隊友做個傳球假動作，把防守者帶開
  if (best && !p.drib && p.holdT > 0.45 && cd < 1.9 && S.shotClock > 5 && S.gameT - (p.pfT || -9) > 6 && Math.random() < 0.16) { const o = teams[p.team].find(t => t !== p && t !== best && hyp(t.pos.x - p.pos.x, t.pos.z - p.pos.z) < 9 && Math.abs(wrap(dirTo(p, t.pos.x, t.pos.z) - p.facing)) < 1.2); if (o && passFake(p, o)) return p.drive; }
  if (best && p.holdT > 0.45 && ((bq > value + 0.18 && bq > 0.95 && Math.random() < 0.5) || p.holdT > 3.2 + rand(0, 2.2) || (p.holdT > 1.1 && setT < 13 && nearestOpp(best)[1] > 1.3 && Math.random() < 0.17))) { doPass(p, best); return p.drive; }
  if (p.triT > 0) return p.drive;
  // 進攻節奏：先在弧頂組織，再突破
  const toB = new THREE.Vector3(bx - p.pos.x, 0, -p.pos.z).normalize(), dirNd = new THREE.Vector3(nd.pos.x - p.pos.x, 0, nd.pos.z - p.pos.z), ndd = dirNd.length(); dirNd.normalize(); const scr = S.screen[p.team];
  if (!p.plan || p.plan.t <= 0) { const drv = p.role >= 4 ? 0.25 : clamp(0.04 + setT * 0.045, 0.08, 0.66) + (cd > 2.4 ? 0.3 : 0) + (p.slash ? 0.12 : 0) + (smart(p) ? [0.14, -0.06, -0.24, -0.34][Math.min(3, laneCrowd(p))] : 0); p.plan = Math.random() < drv ? { k: 'drive', t: rand(0.9, 1.5), sp: Math.random() < 0.65 } : { k: 'probe', t: rand(0.7, 1.4), v: clamp(p.pos.z + rand(1.4, 2.8) * (Math.random() < 0.5 ? -1 : 1), -5.2, 5.2), u: clamp(d + rand(-0.8, 0.8), 7.4, 9.2) }; } p.plan.t -= 0.25;
  if (globalThis.CAL && p.plan.k === 'drive') calDrive(p, d);
  let tx = bx - s * 1.0, tz = 0, spd = 1, sprint = p.plan.sp;
  if (p.plan.k === 'probe' && d > 5.5) { const w = toWorld(p.team, Math.sqrt(Math.max(4, p.plan.u ** 2 - p.plan.v ** 2)), p.plan.v); tx = w.x; tz = w.z; spd = 0.5; sprint = false; }
  else if (ndd < 1.6 && dirNd.dot(toB) > 0.72) { const gap = driveGap(p, toB); tx = p.pos.x + gap.x * 2.8; tz = p.pos.z + gap.z * 2.8; }
  if (S.fc) tx = s > 0 ? Math.max(tx, 0.8) : Math.min(tx, -0.8); p.drive = { x: clamp(tx, -HX + 0.6, HX - 0.6), z: clamp(tz, -HZ + 0.6, HZ - 0.6), sprint, spd }; return p.drive;
}
// 自己和籃框之間有沒有人擋：切入路線左右各 1.3 公尺（靠近籃框那一段放寬到 1.8）、從自己前面半公尺到籃框後面一點，裡面沒有站得住的防守者＝空的。
// 在身後追的、並排跑的不算擋
function rimOpen(p) {
  const bx = basketX(p.team), dx = bx - p.pos.x, dz = -p.pos.z, d = hyp(dx, dz) || 1, ux = dx / d, uz = dz / d;
  for (const o of opp(p)) { if (downed(o) || !solid(o)) continue; const ex = o.pos.x + o.vel.x * 0.2 - p.pos.x, ez = o.pos.z + o.vel.z * 0.2 - p.pos.z, t = ex * ux + ez * uz; if (t < 0.5 || t > d + 0.5) continue; if (Math.abs(ex * uz - ez * ux) < (t > d - 1.6 ? 1.8 : 1.3)) return false; }
  return true;
}
function canFeed(p,to) {
  if(!passOption(to))return false;
  if(laneClear(p,to))return true;
  // Don't bank on a window that may close before the ball returns from a dribble.
  if(S.phase!=='live' || !smart(p) || isUser(p) || p.A.bl.fly ||
     S.shotClock<2.6 || S.clock<2.6 || to.action || airborne(to) || downed(to) ||
     (S.fc && !inFront(p.team,to.pos.x)))return false;
  return indirectPass(p,to,opp(p));
}
function laneClear(a, b) {
  if(!passOption(b))return false;
  const ax = a.pos.x, az = a.pos.z, dx = b.pos.x - ax, dz = b.pos.z - az, L2 = dx * dx + dz * dz;
  for (const q of opp(a)) {
    const t = clamp(((q.pos.x - ax) * dx + (q.pos.z - az) * dz) / L2, 0, 1);
    if (hyp(ax + dx * t - q.pos.x, az + dz * t - q.pos.z) < 0.9 && t > 0.1) return false;
  }
  return true;
}

// 投籃假動作：真人的假投（球舉過眉毛、膝蓋跟著伸），防守者可能被騙跳起來；同一波一直做就不靈了
function pumpFake(p) {
  if (p.drib) pickUp(p); const one = p.num % 2, n = one ? 'pf1' : 'pf2', A = act(p, 'fake', n, { match: one ? [6, 14] : [5, 13], late: 0.05, rate: 1.75, tgt: { yaw: dirTo(p, basketX(p.team), 0) }, key: 'top', gain: 1.6 }); A.to = A.ev.top + 14; p.shotKind = null; p.fakes = S.gameT - (p.fakeT || -9) < 6 ? (p.fakes || 0) + 1 : 1; p.fakeT = S.gameT; if (!isUser(p)) return A; tutEv('fake'); scNote(p, 'fk', 'f', 0.93); const sr = scoutRead(p), wise = sr ? 1.1 - 0.95 * sr.fake : 1;
  for (const q of opp(p)) { if (isUser(q) || !canAct(q) || q.contestT > 0) continue; const d = hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z), three = isThreeSpot(p.pos.x, p.pos.z, p.team); if (d > 2.7) continue; const rush = hyp(q.vel.x, q.vel.z) > 2 ? 0.22 : 0, ch = (0.22 + 0.17 * (three ? p.three : p.shoot) + rush + (S.shotClock < 4 ? 0.15 : 0)) * [1.2, 1, 0.8][S.diff] / clamp(q.def, 0.8, 1.4) * Math.pow(0.5, p.fakes - 1) * (d > 1.9 ? 0.55 : 1) * wise; if (Math.random() < ch) { q.bitFake = 1; q.contestT = rand(0.13, 0.24); q.contestOf = p; } else q.handsUp = 0.55; }
  return A;
}

// ================= 身體碰撞：先看到人就繞開、真的碰到就頂住不穿過去，手臂也不會插進別人身體 =================
const TORSO = 0.168, _sg = { d: 0, x: 0, y: 0, z: 0 };   // 軀幹膠囊半徑（骨架單位）：骨盆到脖子
// 兩段線段最近距離；_sg.xyz＝從第二段指向第一段的向量
function segGap(P, a, b, M, c, d) {
  a *= 3; b *= 3; c *= 3; d *= 3; const ux = P[b] - P[a], uy = P[b+1] - P[a+1], uz = P[b+2] - P[a+2], vx = M[d] - M[c], vy = M[d+1] - M[c+1], vz = M[d+2] - M[c+2], rx = P[a] - M[c], ry = P[a+1] - M[c+1], rz = P[a+2] - M[c+2];
  const A = ux*ux + uy*uy + uz*uz, E = vx*vx + vy*vy + vz*vz, F = vx*rx + vy*ry + vz*rz, C = ux*rx + uy*ry + uz*rz, B = ux*vx + uy*vy + uz*vz, D = A * E - B * B; let s = D > 1e-9 ? clamp((B * F - C * E) / D, 0, 1) : 0, t = (B * s + F) / E; if (t < 0) { t = 0; s = clamp(-C / A, 0, 1); } else if (t > 1) { t = 1; s = clamp((B - C) / A, 0, 1); }
  _sg.x = rx + ux * s - vx * t; _sg.y = ry + uy * s - vy * t; _sg.z = rz + uz * s - vz * t; return _sg.d = Math.hypot(_sg.x, _sg.y, _sg.z);
}
const solid = q => q.A && !q.hidden && (!downed(q) || q.action === 'dive');
let _side = null; const sideFolk = () => _side || (_side = [...dancers, mascot, ...coaches].filter(Boolean));   // 站在線外、會讓路的人
// 移動前先看路：照目前的方向再走 0.85 秒會撞到誰，就提早往旁邊繞（腳步自己踩出來，不是被推著滑）
function avoid(p, g) {
  const sp = hyp(g.vx, g.vz); if (sp < 0.5 || p.action || p.scripted) return; const nx = -g.vz / sp, nz = g.vx / sp, user = isUser(p), sc0 = S.screen[p.team], scr = sc0 && sc0.screener === p && sc0.stage === 'set' ? sc0 : null; /* 要去擋人的不用閃開他要擋的那個防守者（持球的隊友還是要繞開，不能把他撞開） */ let side = 0, brake = 1; p.avT = (p.avT || 0) - S.dt;
  const out = Math.abs(p.pos.x) > HX - 1.5 || Math.abs(p.pos.z) > HZ - 1.5, M = players.length, N = M + refs.length;   // 跑到線外附近：啦啦隊、吉祥物、教練也要繞開
  for (let i = 0; i < (out ? N + sideFolk().length : N); i++) {
    const q = i < M ? players[i] : i < N ? refs[i - M] : _side[i - N];   /* 場上的裁判也要繞開，裁判自己走路也會繞開球員 */
    if (q === p || (p.pairing && p.pairing===q.pairing) || !solid(q) || q.boxing === p || p.boxing === q || q.action === 'hang' || (scr && q === guardOf(scr.handler))) continue; const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, D = hyp(dx, dz); if (D > 3.4 || D < 1e-3) continue;
    const rx = g.vx - q.vel.x, rz = g.vz - q.vel.z, a = rx * rx + rz * rz;
    if(a<.2)continue;
    let horizon=.85;
    if(i>=N && S.phase==='inbound' && S.ib?.thrower===p && ball.holder===p){
      // Predict up to the mark. A standing attendant BEYOND the spot
      // cannot obstruct a back-step that ends a metre in front of them.
      const mark=S.ib.stance;
      horizon=Math.min(horizon,hyp(mark.x-p.pos.x,mark.z-p.pos.z)/sp);
    }
    const t=clamp((dx*rx+dz*rz)/a,0,horizon);
    if(t<=0)continue; const cx = dx - rx * t, cz = dz - rz * t, m = hyp(cx, cz), R = 0.37 * (p.scale + q.scale) + (q.team === p.team ? 0.1 : 0); if (m >= R) continue;
    const lat = cx * nx + cz * nz; let sd = lat > 0 ? -1 : 1; if (Math.abs(lat) < 0.16 && p.avT > 0) sd = p.avS; p.avS = sd; p.avT = 0.45; // 一旦決定從哪邊繞就不要反覆
    const mine = ball.holder === q && q.team >= 0 && guardOf(q) === p, k = (1 - m / R) * (1 - t / 0.9) * (user ? 0.45 : mine ? 0.35 : ball.holder === p ? 0.85 : 1.15); side += sd * k; if (D < R * 1.25 && (dx * g.vx + dz * g.vz) / (D * sp) > 0.75) brake = Math.min(brake, user ? 0.8 : 0.55);
  }
  if (!side && brake === 1) return; side = clamp(side, -1.1, 1.1); const f = Math.max(0.15, 1 - Math.abs(side) * 0.55) * brake; g.vx = g.vx * f + nx * side * sp * 0.85; g.vz = g.vz * f + nz * side * sp * 0.85; const l = hyp(g.vx, g.vz); if (l > sp) { g.vx *= sp / l; g.vz *= sp / l; } g.tx = g.tz = null;
}
// 被衝過來的人頂到：自己往後退一兩步
function shoved(p, x, z, v) { if (p.action || airborne(p) || p === ball.holder) return; p.shoveT = 0.24; p.shoveX = x * v; p.shoveZ = z * v; }
// 碰撞發生在蒙皮之後。把本格修正量同步到關節和骨架，下一對碰撞也看得到更新的位置。
// The carry is relative to the athlete until the hands reach the rim.
// Once the rim is the anchor, a late shoulder correction would move the
// entire skeleton away from a stationary ball. Resolve that contact on
// the free player, including the second pass for sleeves and shorts.
function rimAnchor(p){
  return p.action==='hang' || p.unhook && p.unhook.t<.13 && p.dunk?.grip ||
    p.dunk && p.A.rim && !p.dunk.releasedGrip &&
    (p.dunk.g || p.A.fixU>.28);
}
function separateBody(p, dx, dz) {
  if (!dx && !dz) return;
  shift(p, dx, dz);
  const b = p.A.body, P = b.P, M = b.sk.data, ball = p.A.bl;
  for (let i = 0; i < P.length; i += 3) { P[i] += dx; P[i+2] += dz; }
  const left=braceLeg(p.A.an,0,dx,dz),right=braceLeg(p.A.an,1,dx,dz);
  if(left || right)b.skin();
  else {
    for (let i = 0; i < RBN; i += 16) { M[i+12] += dx; M[i+14] += dz; }
    // A rigid shift bypasses skin(). Invalidate the sampled hand
    // positions before a second collision or the pass/catch test.
    if(b.sk.boneTexture)b.sk.boneTexture.needsUpdate=true;
  }
  if (ball.on && !ball.fly && !rimAnchor(p)) { ball.x += dx; ball.z += dz; }
}
// 每一格：兩兩檢查身體有沒有疊到，疊到就沿著接觸方向推開；衝得快的停下來、站著的往後退，空中的人也算。
// 拿著球站定（只能用軸心腳轉身）的人幾乎不會被擠動——貼上來的防守者自己退開；不然他被一路擠著走，軸心腳就得離地，看起來像走步
const separation={};
function facingPartner(a,b,nx,nz){
  const pair=a.pairing;
  return pair?.bump && pair===b.pairing && pair.pulse>.22 &&
    !(a.A.near?.length>1 || b.A.near?.length>1) &&
    nx*Math.sin(a.facing)+nz*Math.cos(a.facing)>.90 &&
    nx*Math.sin(b.facing)+nz*Math.cos(b.facing)<-.90;
}
// Follow the clothes and moving limbs after the primary torso response.
// Project the contact onto the court, sharing displacement according to
// support. Protect the ball handler, the pivot foot and the hanging player.
function clearUniforms(dt){
  if(globalThis.LITE)return;
  const n=players.length;
  // A correction between two players may push one of them straight
  // back into a third. Identify just those groups, without adding
  // another impulse or changing the response of isolated pairs.
  let near=0,crowd=0;
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
    const a=players[i],b=players[j];
    if(!solid(a)||!solid(b))continue;
    const dx=b.pos.x-a.pos.x,dz=b.pos.z-a.pos.z;
    if(dx*dx+dz*dz>1.35*1.35)continue;
    const pair=(1<<i)|(1<<j);
    crowd|=near&pair;
    near|=pair;
  }
  for(let k=0;k<(crowd?7:3);k++){
    let pending=false;
    const reverse=k>=3 && k%2;
    for(let u=0;u<n;u++)for(let v=u+1;v<n;v++){
      const i=reverse?n-1-u:u,j=reverse?n-1-v:v;
      const cluster=crowd&((1<<i)|(1<<j));
      if(k>=3&&!cluster)continue;
      const a=players[i],b=players[j];
      if(!solid(a)||!solid(b))continue;
      const dx=b.pos.x-a.pos.x,dz=b.pos.z-a.pos.z,d2=dx*dx+dz*dz;
      if(d2>2.25)continue;
      const d=Math.sqrt(d2),nx=d>.0001?dx/d:1,nz=d>.0001?dz/d:0;
      const front=a.pairing && facingPartner(a,b,nx,nz);
      const gap=kitGap(b.A,a.A,separation,nx,nz,cluster,front,S.phase==='live' || S.phase==='tipoff' || S.phase==='practice');
      if(gap<.0006)continue;
      const fixedA=a.A.an.pin||rimAnchor(a),fixedB=b.A.an.pin||rimAnchor(b);
      if(fixedA&&fixedB)continue;
      const wa=fixedA ? 0 : fixedB ? 1 : a===ball.holder ? .14 : b===ball.holder ? .86 :
        a.screening ? .18 : b.screening ? .82 : a.action&&!b.action ? .24 : b.action&&!a.action ? .76 : .5;
      if(!k){
        // Only the closing component loads the stance. Brushing past an
        // outstretched hand must not cancel the other player's stride.
        const speed=(a.vel.x-b.vel.x)*nx+(a.vel.z-b.vel.z)*nz;
        const load=smooth(.004,.047,gap)*smooth(1.16,.75,d);
        if(speed>.65 && load>0){
          const hit=speed*(.32+.54*load);
          absorbContact(a.A.an,b.A.an,-nx,-nz,hit,wa);
          absorbContact(b.A.an,a.A.an,nx,nz,hit,1-wa);
          const brake=speed*load*(1-Math.exp(-dt*17));
          const ma=a.A.an.sim,mb=b.A.an.sim;
          if(!a.A.an.act){ma.vx-=nx*wa*brake;ma.vz-=nz*wa*brake;}
          if(!b.A.an.act){mb.vx+=nx*(1-wa)*brake;mb.vz+=nz*(1-wa)*brake;}
        }
      }
      if(k===3 && separation.caught && gap>.074)
        withdrawArm(separation.caught>0 ? b.A : a.A,separation,dt);
      const dist=uniformStep(separation,k,cluster,dt);
      const x=separation.x*dist,z=separation.z*dist;
      separateBody(a,-x*wa,-z*wa);
      separateBody(b,x*(1-wa),z*(1-wa));
      pending=true;
    }
    if(!pending)break;
  }
}
function bodies(dt) {
  S.chargeCD -= dt; const n = players.length;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const a = players[i], b = players[j]; if (!solid(a) || !solid(b)) continue; let dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = hyp(dx, dz); if (d > 1.7) continue;
    // The broad hip-to-neck cylinder otherwise repels the pair before
    // the sternum, shoulder and jaw constraints in clearUniforms run.
    const depth=a.pairing && d>.01 && facingPartner(a,b,dx/d,dz/d) ? .141 : TORSO;
    const pa = a.A.an.pin, pb = b.A.an.pin, ka = a.A.k, kb = b.A.k, gap = segGap(b.A.body.P, 0, 4, a.A.body.P, 0, 4), deep = depth * (ka + kb) - gap, up = Math.abs(a.A.body.P[1] - b.A.body.P[1]), circ = up < 0.55 && !pa && !pb ? 0.33 * (a.scale + b.scale) - d : 0; let pen = Math.max(deep, circ); if (pen <= 0) continue;
    let nx = dx / (d || 1), nz = dz / (d || 1); if (deep > 0 && deep >= circ) { const h = hyp(_sg.x, _sg.z); if (h > 0.035) { nx = _sg.x / h; nz = _sg.z / h; } } if (d < 1e-3) { nx = 1; nz = 0; }
    if (circ > 0 && S.phase === 'live' && S.chargeCD < 0 && a.team !== b.team && contactFoul(a, b, nx, nz)) continue;
    const fa = !!(a.A.an.act && a.action !== 'pickup'), fb = !!(b.A.an.act && b.action !== 'pickup'); let wa = pa ? 0 : pb ? 1 : a.post && a.team !== b.team ? 0.2 : b.post && a.team !== b.team ? 0.8 : fa && !fb ? 0.24 : fb && !fa ? 0.76 : 0.5; if (a.screening && !b.screening) wa = 0.12; else if (b.screening && !a.screening) wa = 0.88;
    { const ha = a === ball.holder && a.A.an.pvOn && !a.action && !a.drib, hb = b === ball.holder && b.A.an.pvOn && !b.action && !b.drib; if (ha && !hb) wa = Math.min(wa, 0.12); else if (hb && !ha) wa = Math.max(wa, 0.88); }
    // 隊友碰到持球的人：隊友讓開（正在幫他擋人的除外——那是他要貼著肩膀繞過去的）
    if (a.team === b.team && !pa && !pb) { if (a === ball.holder && !b.screening) wa = Math.min(wa, 0.15); else if (b === ball.holder && !a.screening) wa = Math.max(wa, 0.85); }
    // Check the foul first, even if the player is reaching the rim.
    if(rimAnchor(a))wa=0;
    else if(rimAnchor(b))wa=1;
    const va = (a.vel.x * nx + a.vel.z * nz), vb = -(b.vel.x * nx + b.vel.z * nz), cl = Math.max(0, va) + Math.max(0, vb), ov = Math.min(pen, (2.2 + Math.min(5, pen * 24) + cl * 0.35) * dt); separateBody(a, -nx * ov * wa, -nz * ov * wa); separateBody(b, nx * ov * (1 - wa), nz * ov * (1 - wa)); a.A.an.pushT = b.A.an.pushT = 0.12;
    const closing=va+vb;
    absorbContact(a.A.an,b.A.an,-nx,-nz,closing,wa);
    absorbContact(b.A.an,a.A.an, nx, nz,closing,1-wa);
    // 往對方衝的速度被身體擋掉
    for (const [p, v, s] of [[a, va, 1], [b, vb, -1]]) if (v > 0 && !p.A.an.act) { const m = p.A.an.sim, c = v * (p.screening ? 0.2 : 0.55) * Math.min(1, dt * 20); m.vx -= nx * s * c; m.vz -= nz * s * c; }
    for (const [p, v, s] of [[a, va, 1], [b, vb, -1]]) { const A = p.A.an.act; if (A && A.tgt && A.tgt.x != null && p.action !== 'dunk' && p.action !== 'pickup') { A.tgt.x -= nx * s * ov * 0.6; A.tgt.z -= nz * s * ov * 0.6; } }
    if (S.phase === 'live' && pen > 0.03 && cl > 1.2) { if (fa && !fb) shoved(b, nx, nz, 1.3 + cl * 0.3); else if (fb && !fa) shoved(a, -nx, -nz, 1.3 + cl * 0.3); if (cl > 3 && (a.bumpS || 0) < S.gameT) { a.bumpS = b.bumpS = S.gameT + 0.7; sfx.bump && sfx.bump(clamp(cl / 7, 0.2, 0.7)); } }
  }
  clearUniforms(dt);
  for (const p of players) { if (!p.A) continue; const N = p.A.near || (p.A.near = []); N.length = 0; if (!solid(p)) continue; for (const q of players) if (q !== p && solid(q) && hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < 1.5) N.push(q.A); }
}
// 裁判和球員（或另一位裁判）疊到：裁判讓開；正拿著球等著遞給發球的人時站得穩一點，兩個人各退一些
// 啦啦隊、吉祥物、教練站在線外：球員衝出界時他們往後讓
function sideBodies(dt) {
  for (const p of players) {
    if (!solid(p) || Math.abs(p.pos.x) < HX - 0.6 && Math.abs(p.pos.z) < HZ - 0.2) continue;
    for (const d of sideFolk()) { if (!solid(d)) continue; const dx = d.pos.x - p.pos.x, dz = d.pos.z - p.pos.z, l = hyp(dx, dz), pen = 0.33 * (p.scale + d.scale) + (d === mascot ? 0.12 : 0) - l; if (pen <= 0) continue; const ov = Math.min(pen, (2.6 + Math.min(5, pen * 24)) * dt); separateBody(d, (l < 1e-3 ? 1 : dx / l) * ov, (l < 1e-3 ? 0 : dz / l) * ov); d.A.an.pushT = 0.12; }
  }
}
function refBodies(dt) {
  for (let i = 0; i < refs.length; i++) {
    const r = refs[i]; if (!solid(r)) continue; const busy = S.rb && S.rb.r === r && S.rb.st === 'ref';
    for (let j = 0; j < players.length + i; j++) {
      const q = j < players.length ? players[j] : refs[j - players.length]; if (!solid(q)) continue; const dx = r.pos.x - q.pos.x, dz = r.pos.z - q.pos.z, d = hyp(dx, dz), pen = 0.4 * (r.scale + q.scale) - d; if (pen <= 0 || q.jy > 0.6) continue;   /* 比球員之間多留一點，手臂擺動時才不會擦進裁判身體 */
      const nx = d < 1e-3 ? 1 : dx / d, nz = d < 1e-3 ? 0 : dz / d, cl = Math.max(0, q.vel.x * nx + q.vel.z * nz) + Math.max(0, -r.vel.x * nx - r.vel.z * nz), ov = Math.min(pen, (2.2 + Math.min(5, pen * 24) + cl * 0.35) * dt), w = q.team < 0 || busy && q !== ball.holder && !q.A.an.act ? 0.5 : 1;
      separateBody(r, nx * ov * w, nz * ov * w); r.A.an.pushT = 0.12; if (w < 1) { separateBody(q, -nx * ov * (1 - w), -nz * ov * (1 - w)); q.A.an.pushT = 0.12; }
    }
  }
}
// 帶球撞人、阻擋犯規
function contactFoul(a, b, nx, nz) {
  const [h, df, sgn] = ball.holder === a ? [a, b, 1] : (ball.holder === b ? [b, a, -1] : [null]); if (!h || airborne(h) || (h.vel.x * nx + h.vel.z * nz) * sgn <= 3.6) return false;
  S.chargeCD = 2.5; const dsp = speedOf(df), faceDot = Math.sin(df.facing) * (h.pos.x - df.pos.x) + Math.cos(df.facing) * (h.pos.z - df.pos.z), inRA = hyp(df.pos.x - basketX(h.team), df.pos.z) < RA_R + 0.1, set = dsp < 0.6 && faceDot > 0.15 && df.guard;
  if (set && !inRA) { if (Math.random() < 0.15) { callFoul(h, df, 'charge'); fallDown(df, dirTo(df, h.pos.x, h.pos.z)); return true; } } else if (Math.random() < (inRA ? 0.18 : 0.2)) { callFoul(df, h, 'block'); if (Math.random() < 0.3 && !(h.A.an.act && h.A.an.act.air)) { h.mv = null; fallDown(h, null); } return true; } return false;
}

// ================= 隊友主動幫忙：持球掩護（擋拆、外彈）、無球掩護、空中接力 =================
const SIGNAL = { call: 'sgF', lob: 'sgL', want: 'sgC' }, signal = (p, k) => { if (!p.action && p.A && !p.A.an.ov && !isUser(p) &&
  ball.holder?.passTo!==p && ball.pass?.to!==p && db.by[SIGNAL[k]]) gesture(p, SIGNAL[k]); };
// 往哪一邊擋：看兩側哪邊人少，就把持球者帶往那邊
function openSide(h) { const s = S.attack[h.team], bx = basketX(h.team); let w = 0; for (const q of players) { if (q === h || q === guardOf(h)) continue; const u = (bx - q.pos.x) * s; if (u < -1 || u > 9) continue; const dz = q.pos.z - h.pos.z; if (Math.abs(dz) < 0.4) continue; w += Math.sign(dz) * (q.team === h.team ? 0.7 : 1) / (1 + Math.abs(dz) * 0.35); } if (h.pos.z > 3.4) w += 1.5; if (h.pos.z < -3.4) w -= 1.5; w += s * userStyle(h).side * 1.3; return w > 0 ? -1 : 1; }
// 掩護結束。下一次掩護至少隔一段時間才來（從結束起算）：玩家持球時，用過的隔 6～8 秒、沒用到的隔 11～14 秒，不然他一站定隊友就一個接一個跑來擋，人全擠在球旁邊
function endScreen(t, cd) { const c = S.screen[t]; if (c && c.screener) c.screener.screening = false; S.screen[t] = null; if (cd != null) S.screenCD[t] = cd; else if (c) S.screenCD[t] = Math.max(S.screenCD[t], c.user ? (c.used ? rand(6, 8) : rand(11, 14)) * (1 - 0.35 * userStyle(c.handler).three) : 3); }
function updateScreens(dt) {
  if (S.fc !== S.fcP) { S.fcP = S.fc; const t = S.poss; if (S.fc && t >= 0 && S.phase === 'live') { const O = S.offCD || (S.offCD = [3, 3]), r = Math.random(), pl = S.play[t]; if (pl === 'pnr' || (pl !== 'three' && r < 0.4)) { S.screenCD[t] = Math.min(S.screenCD[t], rand(0, 0.8)); O[t] = 3; } else { O[t] = rand(0, 0.6); S.screenCD[t] = Math.max(S.screenCD[t], 4.5); } } } // 過半場後先跑一套：擋拆，或先幫射手做無球掩護
  for (let t = 0; t < 2; t++) {
    S.screenCD[t] -= dt; const h = ball.holder, mine = h && h.team === t, live = S.phase === 'live', user = mine && isUser(h); let sc = S.screen[t];
    // Let a backdoor cut finish before starting the next pick and roll.
    if (!sc && !bookOn(t) && live && mine && S.poss === t && S.fc && !h.post && !h.action && S.shotClock > 8 &&
        !teams[t].some(p=>p!==h && (p.cutting>0 || p.oop))) {
      const pnr = S.play[t] === 'pnr', d = distB(h), g = guardOf(h), gd = g ? hyp(g.pos.x - h.pos.x, g.pos.z - h.pos.z) : 9, wait = user ? (inp.mag < 0.55 ? 1.1 : 2.0) * (1 - 0.35 * userStyle(h).three) : pnr ? 0.4 : 1.0;
      if (g && !downed(g) && gd < 2.6 && d > 5.8 && d < 10 && h.holdT > wait && h.role < 3 && (S.screenCD[t] < 0 || (pnr && S.screenCD[t] < 4))) {
        const far = q => hyp(q.pos.x - h.pos.x, q.pos.z - h.pos.z), C = teams[t].filter(p => p !== h && !p.post && !downed(p) && !p.action && far(p) < 9.5 && (p.role >= 3 || (p.role === 2 && p.H > 1.95))).sort((a, b) => far(a) - (a.role >= 3 ? 1.5 : 0) - far(b) + (b.role >= 3 ? 1.5 : 0));
        if (C.length) { const p = C[0], side = openSide(h); p.cutting = 0; p.relocT = 0; p.vcutT = 0; S.screen[t] = sc = { screener: p, handler: h, stage: 'set', t: 0, side, spot: V3(p.pos.x, 0, p.pos.z), pop: p.three > 1.05 && Math.random() < 0.65 + 0.3 * userStyle(h).drive - 0.35 * userStyle(h).three, used: false, user }; S.screenCD[t] = user ? rand(5, 8) : pnr ? rand(5, 8) : rand(8, 13); cast(['pnr'], { pri: 2, ttl: 0.8, pr: 0.25, cd: 60 }); }
      }
    }
    if (!sc) { if (bookOn(t)) { if (S.off) S.off[t] = null; continue; } offBall(t, dt, h, live && S.poss === t && (mine || ball.state === 'pass'), mine); continue; }
    if (S.off && S.off[t]) S.off[t] = null; sc.t += dt; const p = sc.screener, H = sc.handler; if (!p.onCourt || !live || downed(p) || (ball.holder !== H && sc.stage !== 'roll' && sc.stage !== 'pop')) { endScreen(t); continue; }
    if ((sc.stage === 'roll' || sc.stage === 'pop') && (ball.holder && ball.holder.team !== t || S.poss !== t)) { endScreen(t); continue; }
    const g = guardOf(H), s = S.attack[t], bx = basketX(t);
    if (sc.stage === 'set' || sc.stage === 'hold') { // 站位：貼在防守者旁邊、面向他，擋住他要追的那條路
      const ux = bx - H.pos.x, uz = -H.pos.z, l = hyp(ux, uz) || 1, lx = -uz / l, lz = ux / l, sd = sc.side * (lz >= 0 ? 1 : -1), ox = sc.ox = lx * sd, oz = sc.oz = lz * sd, tx = g.pos.x + .16*g.vel.x + ox * .77 - ux / l * 0.12, tz = g.pos.z + .16*g.vel.z + oz * .77 - uz / l * 0.12;
      if (sc.stage === 'set') { sc.spot.x = lerp(tx, sc.spot.x, Math.exp(-dt * 6)); sc.spot.z = lerp(tz, sc.spot.z, Math.exp(-dt * 6)); const dd = hyp(p.pos.x - tx, p.pos.z - tz); if (!sc.sg && dd < 5) { sc.sg = 1; signal(p, 'call'); } if (dd < .64 || (sc.t > 1.65 && dd < .95)) { sc.stage = 'hold'; sc.t = 0; sc.spot.set(p.pos.x, 0, p.pos.z); } else if (sc.t > 3.4) { endScreen(t, sc.user ? rand(9, 12) : 2.5); continue; }   /* 玩家持球時沒擋成：隔久一點才再來，不要一個接一個來擋 */ }
      else {
        const pass = distB(H) < distB(p) - 0.15 || Math.sign((H.pos.x - p.pos.x) * lx + (H.pos.z - p.pos.z) * lz) === sd && hyp(H.pos.x - p.pos.x, H.pos.z - p.pos.z) < 1.9; if (pass) sc.used = true;
        if (g && g.slowT <= 0 && hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z) < 0.8 && speedOf(g) > 0.8) { // 防守者撞上掩護
          g.slowT = fresh(g.team) ? 0.42 : 0.75; g.screenHitT = 1.5; sfx.bump && sfx.bump(0.35);
        }
        // 兩名防守者都上來包夾，提早順下。
        const second = guardOf(p);
        const trap = sc.t > .32 && second && second !== g &&
          hyp(second.pos.x-H.pos.x,second.pos.z-H.pos.z)<1.85 &&
          hyp(g.pos.x-H.pos.x,g.pos.z-H.pos.z)<1.7;
        if (trap) sc.pop = false;
        if (trap || (sc.used && sc.t > .4) || sc.t > (user ? 2.6 : 1.7)) { sc.stage = sc.pop ? 'pop' : 'roll'; sc.t = 0; sc.rs = Math.abs(H.pos.z) > .5 ? -Math.sign(H.pos.z) : -sc.side; }
      }
    } else if (sc.stage === 'roll') { if (!sc.lb && distB(p) < 4.6 && ball.holder === H && nearestOpp(p)[1] > 0.9) { sc.lb = 1; signal(p, p.canDunk ? 'lob' : 'want'); } if (sc.t > 2.4) { endScreen(t); continue; } }
    else if (sc.stage === 'pop') { if (!sc.lb && sc.t > 0.7) { sc.lb = 1; signal(p, 'want'); } if (sc.t > 2.2) { endScreen(t); continue; } }
  }
}
// 掩護的人現在該去哪裡
function screenSpot(p, sc) {
  if (sc.stage === 'roll') {
    const space = ball.holder === sc.handler && distB(sc.handler) < 3.7;
    return { ...toWorld(p.team, 1.25, sc.rs * (space ? 2.18 : .87)), run: true };
  }
  if (sc.stage === 'pop') { const sd = sc.handler.pos.z - p.pos.z > 0 ? -1 : 1, w = toWorld(p.team, 5.9, sd * 5.0); return { ...w, run: true }; } return { x: sc.spot.x, z: sc.spot.z, run: hyp(sc.spot.x - p.pos.x, sc.spot.z - p.pos.z) > 1.4 };
}
// 無球掩護：大個子去擋射手的防守者，射手貼著他的肩膀繞出來接球
function offBall(t, dt, h, ok, mine) {
  const O = S.off || (S.off = [null, null]), CD = S.offCD || (S.offCD = [3, 3]); CD[t] -= dt * (1 + 0.5 * userStyle(h).three); let o = O[t];
  // Once the ball handler commits, release the off-ball pair to the
  // wings. Let a pass already aimed at the runner finish.
  if (mine && h && drivePressure(h)>.35) {
    if(o){ O[t]=null; CD[t]=Math.max(CD[t],1.2); }
    return;
  }
  if (!o) {
    if (!ok || !mine || !S.fc || h.post || (h.action && h.action !== 'move') || CD[t] > 0 || S.shotClock < 9 || S.play[t] === 'post' || distB(h) < 6 || h.holdT < 0.15 || (S.trans && S.trans.team === t && S.trans.t > 2)) return;
    const R = teams[t].filter(p => p !== h && p.role >= 1 && p.role <= 2 && !(p.cutting > 0) && !p.action && !downed(p) && !isUser(p) && hyp(p.pos.x - h.pos.x, p.pos.z - h.pos.z) > 4).sort((a, b) => b.three - a.three)[0], B = R && teams[t].filter(p => p !== h && p !== R && p.role >= 3 && !(p.cutting > 0) && !p.action && !p.post && !downed(p) && !isUser(p)).sort((a, b) => Math.abs(a.pos.z - R.pos.z) - Math.abs(b.pos.z - R.pos.z))[0]; CD[t] = R && B ? 1 : 0.4; if (!R || !B) return; if (!leaveOutlet(h, R, B)) { CD[t] = 0.3; return; }   // 兩個人都去跑掩護之前，先確定玩家還有別人可以傳
    // 一律在沒球的那一側跑（球在中間才看射手站哪邊）：射手繞出來的落點如果就是持球人站的地方，兩個人連同各自的防守者會擠成一團
    const sd = h.pos.z > 1.5 ? -1 : h.pos.z < -1.5 ? 1 : R.pos.z >= 0 ? 1 : -1, a = toWorld(t, 1.7, sd * 2.9), b = toWorld(t, 3.3, sd * 3.7), c = toWorld(t, 6.3, sd * 5.0);
    if (hyp(c.x - h.pos.x, c.z - h.pos.z) < 5 || hyp(b.x - h.pos.x, b.z - h.pos.z) < 4) { CD[t] = 0.6; return; }
    O[t] = o = { run: R, big: B, sd, t: 0, stage: 'set', a, b, c }; return;
  }
  o.t += dt; const { run: R, big: B } = o, crowd = h && h.team === t && (hyp(o.c.x - h.pos.x, o.c.z - h.pos.z) < 3.8 || hyp(o.b.x - h.pos.x, o.b.z - h.pos.z) < 3.2);   // 持球人自己走到這一側來了：不跑了，讓出空間
  if (!ok || crowd || h === R || h === B || !R.onCourt || !B.onCourt || downed(R) || downed(B) || R.action || (h && ['shoot', 'layup', 'dunk'].includes(h.action))) { if (B) B.screening = false; O[t] = null; CD[t] = crowd ? rand(3, 5) : rand(1.5, 3.5); return; }
  const near = (p, q, r) => hyp(p.pos.x - q.x, p.pos.z - q.z) < r;
  if (o.stage === 'set') { if ((near(R, o.a, 0.9) && near(B, o.b, 0.6)) || o.t > 2.4) { o.stage = 'run'; o.t = 0; } }
  else if (o.stage === 'run') { if (near(R, o.c, 0.8) || o.t > 1.9) { o.stage = 'show'; o.t = 0; if (nearestOpp(R)[1] > 1.4) signal(R, 'want'); } }
  else if (o.t > 1.1) { B.screening = false; O[t] = null; CD[t] = rand(2, 4.5); }
}
function offSpot(p) { const o = S.off && S.off[p.team]; if (!o) return null; if (p === o.big) return { x: o.b.x, z: o.b.z, run: hyp(o.b.x - p.pos.x, o.b.z - p.pos.z) > 2 }; if (p === o.run) { if (o.stage === 'set') return { x: o.a.x, z: o.a.z, run: isUser(ball.holder) && hyp(o.a.x - p.pos.x, o.a.z - p.pos.z) > 2.2 }; const past = (basketX(p.team) - p.pos.x) * S.attack[p.team] > 3.1; return past ? { x: o.c.x, z: o.c.z, run: true } : { x: o.b.x, z: o.b.z + o.sd * 0.85, run: true }; } return null; }
const isScreening = p => { if (bookScreening(p)) return true; const c = S.screen[p.team], o = S.off && S.off[p.team]; return (c && c.screener === p && c.stage === 'hold') || (o && o.big === p && o.stage === 'run'); };
// 可以接高球直接灌：會灌、正往籃下跑、離籃框近、頭上沒人擋
function lobOK(p, to) { if (!to.canDunk || !lobCan(to) || to.sta < 0.3 || !canAct(to) || distB(p) < 3.4 || distB(p) > 11) return false; const c = S.screen[to.team], roll = to.cutting > 0 || (c && c.screener === to && c.stage === 'roll') || (S.trans && S.trans.team === to.team && speedOf(to) > 4), d = distB(to), bx = basketX(to.team), v = (to.vel.x * (bx - to.pos.x) - to.vel.z * to.pos.z) / Math.max(0.3, d); if (d > 4.8 || d < 0.9 || v < 1.2) return false;
  // Reward an open hard cut even before the play assigns a roll.
  if (!roll && (v < 2.2 || d > 4.1 || nearestOpp(to)[1] < 1.25)) return false; const g = rimGuard(to); return nearestOpp(to)[1] > 0.75 && !(g && g.role >= 3 && hyp(g.pos.x - bx, g.pos.z) < 1.2 && g !== guardOf(to)); }

// 從 p 走到 w 的直線如果會從 (hx, hz) 旁邊 R 公尺內擦過：回傳繞過去的中途點（沿著最近的那一側），不會擦到就回傳 w
function skirt(p, w, hx, hz, R, bx) {
  const px = p.pos.x, pz = p.pos.z, tx = w.x - px, tz = w.z - pz, tl = hyp(tx, tz), cur = hyp(px - hx, pz - hz); if (tl < 0.8 || cur < 0.4) return w;
  if (cur < R) R = Math.min(R, Math.max(0.9, cur - 0.15));   // 已經在範圍裡：直接往外走就好，只要不是從他身上穿過去（不然會沿著圈繞著他轉）
  const u = ((hx - px) * tx + (hz - pz) * tz) / (tl * tl); if (u < 0.03 || u > 0.97) return w; let nx = px + tx * u - hx, nz = pz + tz * u - hz, m = hyp(nx, nz); if (m >= R) return w;
  if (m < 0.15) { nx = -tz / tl; nz = tx / tl; if (nx * (bx - hx) - nz * hz > 0) { nx = -nx; nz = -nz; } m = 1; }   // 正對著他走：從離籃框遠的那一側繞
  return { ...w, x: clamp(hx + nx / m * (R + 0.35), -HX + 0.55, HX - 0.55), z: clamp(hz + nz / m * (R + 0.35), -HZ + 0.45, HZ - 0.45) };
}
// 持球人身邊要留空間：除了正在幫他擋人的那一個，隊友的落點不能在他身邊（外線約 3.8 公尺內；他切到籃下時範圍縮小），已經站在裡面的快點讓開。
// 他正在移動時用他半秒後的位置算，隊友才來得及先讓開。
// 往哪邊讓：盡量照原本要去的方向，但不出界、不站到他切入的路上、不跟別的隊友疊在一起；選定方向後不反覆換。
// 要去的地方在他的另一邊時不從他身邊擦過去，先繞到旁邊再過去
function ballRoom(p, w) {
  const h = ball.holder, t = p.team; if (S.phase !== 'live' || !h || h === p || h.team !== t || p.oop || p.cutting > 0 || airborne(h)) { p.brT = -9; return w; }
  const sc = S.screen[t]; if (sc && sc.screener === p && (sc.stage === 'set' || sc.stage === 'hold')) { p.brT = -9; return w; }
  const open=driveOutlet(p,h);
  if(open){p.brT=-9;return open;}
  const R = clamp(distB(h) * 0.64, 2.2, 4.5), hx = h.pos.x + clamp(h.vel.x * 0.45, -1.8, 1.8), hz = h.pos.z + clamp(h.vel.z * 0.45, -1.8, 1.8), px = p.pos.x, pz = p.pos.z, cx = px - hx, cz = pz - hz, cur = hyp(cx, cz), dx = w.x - hx, dz = w.z - hz, d = hyp(dx, dz), bx = basketX(t);
  // 已經貼在他身邊：先直接退開（他正朝這邊運過來就往旁邊讓），不要在他身邊繞來繞去找路
  { const ox = px - h.pos.x, oz = pz - h.pos.z, o = hyp(ox, oz), hv = hyp(h.vel.x, h.vel.z); if (o < 1.7 && o > 0.05) { let ux = ox / o, uz = oz / o; if (hv > 1 && (ox * h.vel.x + oz * h.vel.z) / (o * hv) > 0.3) { const sd = ox * h.vel.z - oz * h.vel.x >= 0 ? 1 : -1; ux = sd * h.vel.z / hv * 0.9 + h.vel.x / hv * 0.3; uz = -sd * h.vel.x / hv * 0.9 + h.vel.z / hv * 0.3; }
      let x = h.pos.x + ux * 2.5, z = h.pos.z + uz * 2.5; if (Math.abs(z) > HZ - 0.45 || Math.abs(x) > HX - 0.55) { const sd = (w.x - px) * -uz + (w.z - pz) * ux >= 0 ? 1 : -1; x = clamp(px - uz * sd * 2, -HX + 0.55, HX - 0.55); z = clamp(pz + ux * sd * 2, -HZ + 0.45, HZ - 0.45); }   // 背後就是邊線：沿著邊線往要去的那一側走
      p.brT = -9; return { ...w, x, z, run: true }; } }
  if (d < R) {
    const lx = bx - hx, lz = -hz, ll = hyp(lx, lz) || 1, a0 = d > 0.5 ? Math.atan2(dx, dz) : cur > 0.2 ? Math.atan2(cx, cz) : Math.atan2(-lx, -lz), old = S.gameT - (p.brT ?? -9) < 0.6 ? p.brA : null; let best = Infinity, X = w.x, Z = w.z, A = a0;
    for (let k = 0; k < 12; k++) {
      const a = k * 0.5236, x = hx + Math.sin(a) * R, z = hz + Math.cos(a) * R; if (Math.abs(z) > HZ - 0.45 || Math.abs(x) > HX - 0.55 || x * S.attack[t] < 0.8) continue;
      let cost = 1.05 * Math.abs(wrap(a - a0)) + 0.25 * hyp(x - px, z - pz) - (a === old ? 0.9 : 0); const u = ((x - hx) * lx + (z - hz) * lz) / ll, off = Math.abs((x - hx) * lz - (z - hz) * lx) / ll; if (u > 0.3 && off < 1.7) cost += 1.6 * (1.7 - off);   // 他往籃框的路
      if (inKey(x, z, S.attack[t])) cost += 0.8;
      for (const q of teams[t]) { if (q === p || q === h) continue; const s = q.space, e = Math.min(hyp(x - q.pos.x, z - q.pos.z), s && s.h === h ? hyp(x - s.x, z - s.z) : 9); cost += 1.1 * Math.max(0, 2.8 - e); }
      if (cost < best) { best = cost; X = x; Z = z; A = a; }
    }
    if (best === Infinity) return w; p.brA = A; p.brT = S.gameT; w = { ...w, x: X, z: Z, run: w.run || cur < R * 0.62 };
  } else if (cur >= R - 0.2) p.brT = -9;
  return skirt(p, w, hx, hz, Math.min(R, 2.4), bx);
}

// ================= 誰在防持球人、什麼時候才協防 =================
// 玩家操作的隊友（不是照對位防持球人的那個）自己跑上去貼住持球人超過 0.3 秒：兩個人換防——玩家防持球人，原本防他的電腦隊友改去顧玩家丟下的那個人。
// 不換的話就是兩個人擠在持球人身邊、另一個對手沒人防。換了之後維持到這一波防守結束（球權轉換或死球），之後球傳到誰手上都照新的對位；只是路過（不到 0.3 秒）不算
function userSwitch(h, dt) {
  if (S.dmap && (S.phase !== 'live' || S.poss !== 1)) S.dmap = null;
  if (S.dmapB && (S.phase !== 'live' || S.poss !== 0)) S.dmapB = null;   // 球權轉換或死球：回到照位置對位
  const one = (c, k) => {   // c：某個真人操作的人；k：記秒數的地方
    if (AUTO || !h || !c || c.team === h.team || S.phase !== 'live' || !solid(c)) { k.swT = 0; return; } const g = guardOf(h); if (!g || g === c || humans.length && isUser(g)) { k.swT = 0; return; }
    const dx = h.pos.x - c.pos.x, dz = h.pos.z - c.pos.z, l = hyp(dx, dz) || 1, to = (c.vel.x * dx + c.vel.z * dz) / l; if (l > 1.9 && !(l < 3.6 && to > 2)) { k.swT = 0; return; }   // 已經貼上去，或正朝他衝過去
    k.swT = (k.swT || 0) + dt; if (k.swT < 0.22) return; k.swT = 0; userTook(c, h);
  };
  one(ctrl, S); for (const s of humans) one(s.p, s);
}
// 協防只在這幾種情況才上：持球人真的往籃框切、已經殺到籃下、防他的人倒了、或被過了而且對方還在往裡面走。
// 站在中距離運球、背框拿球都不夾——不然對方一個人運球，三四個防守者圍過去
function helpWanted(h) {
  const d = distB(h), prim = guardOf(h), bx = basketX(h.team), drive = ((bx - h.pos.x) * h.vel.x - h.pos.z * h.vel.z) / Math.max(0.3, d);   // drive：往籃框的速度（公尺／秒）
  const beaten = !prim || downed(prim) || (distB(prim, h.team) > d + 0.6 && drive > 0.8);
  const sr = scoutRead(h), more = sr ? sr.drive * SCW.help : 0; if (guardLine(1 - h.team) && !isUser(h)) { S.helpNeed = false; return false; }
  S.helpNeed = (drive > 1.7 - 0.4 * more && d < 7.5 + 1.2 * more) || d < 2.6 || (beaten && d < 9);   // 籃下的人先到位（rimHelper）可以早一點：他只是站到籃框前面，不會跑出去。防守者從起步到跑起來要半秒以上，等對方進到七公尺才動就來不及
  if ((drive > 1.7 - 0.4 * more && d < 6.5 + more) || d < 2.6 || (beaten && d < 7.5)) { S.helpAt = S.gameT; S.helpH = h; return true; }
  // 換回原對位前留一小段反應時間。持球人急停，主防已回到
  // 他與籃框之間，協防就不必再往同一點追半秒。
  const age = S.gameT - (S.helpAt ?? -9);
  if (S.helpH !== h || age >= .45 || d >= 5) return false;
  if (age >= .14 && d >= 3 && drive < 1.25 && prim && !h.action) {
    const dx = prim.pos.x - h.pos.x, dz = prim.pos.z - h.pos.z;
    const ahead = (dx*(bx-h.pos.x) - dz*h.pos.z) / d;
    if (ahead > .15 && dx*dx + dz*dz < 1.9**2) {
      S.helpH = null;
      return false;
    }
  }
  return true;
}
// 弱側低位：進攻的五個人都拉在外線時，防守方每個人都跟著出去，禁區是空的——對方一切進來，籃下根本沒有人可以補。
// 所以離球最遠的那個防守者（他防的人在弱側、隔著兩次傳球以上）先縮到禁區邊站著：站在禁區線外半步（不算防守三秒）、靠自己防的人那一側。
// 他防的人一接到球、或球正傳向他，就撲回去（closeT）；籃下本來就有人（有人防的對象在裡面、或玩家自己站在那裡）就不用
function pickLow(h0) {
  const h = h0 || (ball.state === 'pass' && ball.pass && !ball.pass.lob ? ball.pass.to : null), cur = S.lowMan;
  if (S.phase !== 'live' || !S.fc || !h || h.team < 0 || S.poss !== h.team || (S.back && S.back.team === h.team) || distB(h) > 12.5) return null;   // 回防中另外有人守籃下（10e_rotate.js 的 transSpot）
  const t = 1 - h.team; if (S.defense[t] === 'zone') return null;
  const bx = basketX(h.team), prim = guardOf(h), sc = S.screen[h.team];
  const ok = q => q !== prim && !isUser(q) && solid(q) && !downed(q) && !(q.closeT > 0) && manOf(q) !== h && distB(manOf(q)) >= 4.8 && !(sc && sc.screener === manOf(q));
  let best = null, bs = 5.5 - clamp(1.8 * paintD(t), -2, 0.6), inside = false;   // 籃下強的球隊弱側縮得早，籃下弱的球隊捨不得放掉外線的人
  for (const q of teams[t]) {
    if (q !== prim && solid(q) && !downed(q) && hyp(q.pos.x - bx, q.pos.z) < 3.5 && (isUser(q) || distB(manOf(q)) < 4.8)) inside = true;   // 籃下已經有人
    if (!ok(q)) continue; const m = manOf(q), far = hyp(m.pos.x - h.pos.x, m.pos.z - h.pos.z); if (far < 5.5) continue;
    const v = far + (q.role >= 3 ? 1.2 : 0) - (m.three >= 0.95 && isThreeSpot(m.pos.x, m.pos.z, m.team) ? 1 : 0) + (cur && cur.p === q ? 1.5 : 0) + (hyp(q.pos.x - bx, q.pos.z) < 3.5 ? 1.2 : 0); if (v > bs) { bs = v; best = q; }
  }
  if (inside || !best) { if (cur && S.gameT - cur.at < 0.9 && ok(cur.p)) return cur; return null; }   // 有人穿過禁區一下、或球剛轉到另一邊：晚一點才撤，不要一進一退
  const m = manOf(best), s = S.attack[h.team], same = cur && cur.p === best;
  const side = Math.abs(m.pos.z) > 0.8 ? Math.sign(m.pos.z) : same ? cur.side : Math.abs(h.pos.z) > 0.5 ? -Math.sign(h.pos.z) : best.pos.z < 0 ? -1 : 1;
  let u = clamp(0.5 + 0.17 * (bx - h.pos.x) * s, 0.9, 1.7); const z = side * (KEY_HALF + 0.42);
  for (let k = 0; k < 3; k++) { const x = bx - s * u; if (!players.some(q => q !== best && q.onCourt && solid(q) && hyp(q.pos.x - x, q.pos.z - z) < 0.8)) break; u += 0.9; }   // 那一點已經站了別人（低位要球的人、隊友）：沿禁區線往外讓一步，不頂著人原地踏步
  return { p: best, side, at: S.gameT, x: bx - s * u, z };
}
// 補防的人站的那一點：擋在持球人和籃框之間、靠籃框這一頭（離框 0.9～1.7 公尺，他越近就退得越靠框）。
// 不是貼到他身邊夾，也不跑到外面去迎：站在他身邊的話加上防他的人就是兩個人圍著；站得太外面，他還在外線時籃下的人會被拉出來
function helpSpot(h) { const lane = toRim(h), sr = scoutRead(h), off = clamp(distB(h) - 1.9, 0.9, 1.7 + (sr ? 0.5 * sr.drive * SCW.help : 0)), bx = basketX(h.team); return { x: bx - lane.x * off, z: -lane.z * off, lane }; }   // 試過站到「他等一下會經過的線上」（用速度預判）：他繞弧線時會被帶偏，900 回合測下來每回合多失 0.15 分，所以還是照他現在的位置站
// 這個人現在是不是在補防持球人（協防被指派、或對方起步上籃時負責封的那個）
function helpingNow(p) { const hs = S.helpRot && S.helpRot[p.team]; return p.rimT > 0 || !!(hs && hs.helper === p && hs.handler === ball.holder); }
// 補防的人可以留在禁區裡等：只到他的防守三秒數到 2 秒為止。協防一開一關很多次時，沒在協防的那幾段會一直累計、人卻始終沒離開禁區，
// 數到 2 秒還不走就會被吹——所以過了 2 秒不管是不是在補防都先走出去
// 快攻回防時守籃下的那個人也可以留，但球沒有正在往裡攻的話只留 1.2 秒：從籃下走到禁區外要一秒半，等到 2 秒才走一定超時
function helpStay(p) {
  if (p.dkeyT > 2) return false; if (helpingNow(p)) return true;
  const B = S.back; if (!B || B.rim !== p || B.team === p.team) return false; if (!(p.dkeyT > 1.2)) return true;
  const h = ball.holder; if (!h || h.team !== B.team) return false; const d = distB(h) || 1; return d < 9.5 && ((basketX(h.team) - h.pos.x) * h.vel.x - h.pos.z * h.vel.z) / d > 2;
}
// 籃下的補防：持球人正往籃框切，本來就站在籃框附近（3.6 公尺內）的防守者裡離補防站位最近的那個去擋。不是照對位防他的人、也不是玩家操作的人
function rimHelper(h) {
  const t = 1 - h.team, prim = guardOf(h), bx = basketX(h.team); if (S.defense[t] === 'zone' || !S.fc) return null;
  const hp = helpSpot(h); let best = null, bd = 9; for (const q of teams[t]) { if (q === prim || isUser(q) || !solid(q) || downed(q) || hyp(q.pos.x - bx, q.pos.z) > 3.6) continue; const d = hyp(q.pos.x + 0.19 * q.vel.x - hp.x, q.pos.z + 0.19 * q.vel.z - hp.z); if (d < bd) { bd = d; best = q; } }
  return best ? { helper: best, man: manOf(best), rot: rotFor(h, best, S.helpRot && S.helpRot[t]), handler: h } : null;
}

// 空切和擋拆共用同一條禁區通道。持球人已經切進去時，隊友要留在外圍接應。
function canCut(p) {
  const h = ball.holder, t = p.team, sc = S.screen[t], off = S.off && S.off[t];
  if (!h || h.team !== t || !S.fc || distB(h) < 4.6 || sc || off || S.trans || p.action || p.oop || bookOn(t)) return false;
  if(drivePressure(h)>.35)return false;
  if(!leaveOutlet(h,p))return false;
  return !teams[t].some(q => q !== p && q !== h && (q.cutting > 0 || q.oop || distB(q) < 2.6));
}

// When a downhill drive starts, finish an existing cut alongside the
// basket. Preserve the target once the passer commits or the lob starts.
function drivePressure(h) {
  if(!h || h.post || h.passTo || S.trans)return 0;
  const d=distB(h);
  if(d<.3 || d>8.35)return 0;
  const speed=((basketX(h.team)-h.pos.x)*h.vel.x-h.pos.z*h.vel.z)/d;
  return smooth(.7,2.2,speed);
}
function cutTarget(p) {
  const h=ball.holder;
  const release=h && h.team===p.team && !p.oop ? drivePressure(h) : 0;
  if(!release)return toWorld(p.team,1.1,p.cutSide);
  const side=Math.abs(p.pos.z)>.65 ? Math.sign(p.pos.z) :
    Math.sign(p.cutSide) || (p.idx%2?1:-1);
  return toWorld(p.team,1.1,lerp(p.cutSide,side*2.55,release));
}

// Choose the short corner on the runner's side of a diagonal drive.
// A player exiting the paint must not double back to a formation spot
// when the handler is coming straight down the middle.
function driveOutlet(p, h) {
  if (p===h || p.oop || p.screening || S.screen[p.team]?.screener===p ||
      h.passTo || p.action || drivePressure(h)<.32) return null;
  const dx=basketX(h.team)-h.pos.x, dz=-h.pos.z, d=distB(h);
  const x=p.pos.x-h.pos.x, z=p.pos.z-h.pos.z;
  const along=(x*dx+z*dz)/d, across=(z*dx-x*dz)/d;
  if (along<.1 || along>d+.25 || Math.abs(across)>2.15 || Math.abs(dx)<1.25) return null;
  const gap=across*Math.sign(dx);
  const side=Math.abs(gap)>.24 ? Math.sign(gap) :
    Math.sign(p.vel.z) || Math.sign(p.pos.z) || (p.idx%2?1:-1);
  // Keep the outside foot moving out of the key on the three-second count.
  const exit=p.keyT>1.3;
  if (exit && Math.abs(p.pos.z)>1.25 && side*p.pos.z<0) return null;
  return {x:p.pos.x, z:clamp(p.pos.z+side*Math.max(2.8,3.4-Math.abs(gap)), -HZ+.56,HZ-.56), run:true};
}

// 在戰術原位附近挑落點。把隊友正在去的位置也算進來，留出持球人到籃框的路和傳球角度。
// 持球的人多需要有人接應（0～1）：防守貼在身上、收球了不能再運、進攻時間快到
function ballNeed(h) {
  if (!h || h.post || h.action || h.team < 0) return 0; if (h.needG === S.gameT) return h.needV;
  const near = nearestOpp(h)[1], tight = 1 - smooth(1.0, 1.9, near), stuck = h.usedDrib && !h.drib && h.holdT > .15 ? 1 : 0; h.needG = S.gameT;
  return h.needV = clamp(Math.max(tight * .75 * smooth(.3, .9, h.holdT), stuck) + (S.shotClock < 6 ? .2 : 0), 0, 1);
}
function spreadSpot(p, base) {
  const h = ball.holder, t = p.team, sc = S.screen[t], off = S.off && S.off[t];
  if (S.phase !== 'live' || !S.fc || !h || h.team !== t || p === h || p.oop || p.cutting > 0 ||
      p.vcutT > 0 || p.keyT > 1.3 || sc && sc.screener === p || off && (off.big === p || off.run === p)) {
    p.space = null; return base;
  }
  const prev = p.space, now = S.gameT, drive = drivePressure(h);
  if (prev && prev.h === h && prev.driving === (drive>.35) && prev.until > now && prev.until - now < .4 &&
      hyp(prev.x - h.pos.x, prev.z - h.pos.z) > 2) return prev;
  const bx = basketX(t), rx = bx - h.pos.x, rz = -h.pos.z, len2 = rx*rx + rz*rz;
  const outside = isThreeSpot(base.x, base.z, t), mates = teams[t], dx = h.pos.x, dz = h.pos.z;
  const length = Math.max(.1, Math.sqrt(len2));
  const from = ((p.pos.z-dz)*rx - (p.pos.x-dx)*rz)/length;
  const ahead = ((p.pos.x-dx)*rx + (p.pos.z-dz)*rz)/length;
  let best = Infinity, X = base.x, Z = base.z;
  // 持球的人被貼住、或已經收球不能再運：隊友要主動跑到「球傳得到、身邊沒人」的地方接應，不是照隊形站著等。
  // 長人留在籃下搶籃板，除非他已經收球、真的沒有人可以傳
  const need = globalThis.NORELIEF ? 0 : ballNeed(h) * (p.role >= 3 && p.three < .95 && !(h.usedDrib && !h.drib) ? .25 : 1), D5 = opp(p), hr = need ? lerp(3.7, 3.1, need) : 3.7;
  // 玩家拿球時：外圍的人站在他傳得到的地方。防他的人就擋在面前，站在那個人身後等於不存在；往旁邊挪一步，傳球的路就通了
  const valve = valveOf(h) === p, own = guardOf(p);
  const vis = isUser(h) && !h.post ? (globalThis.VIS ?? 1) * (p.role >= 3 && p.three < .95 && !valve ? .35 : 1) * (1 - .5*drive) * (valve ? 1.8 : 1) : 0, hx = dx + clamp(h.vel.x*.35, -1.6, 1.6), hz = dz + clamp(h.vel.z*.35, -1.6, 1.6);
  // 玩家愛自己切：路讓得更寬，他習慣走的那一側不要站人（10h_scout.js 的 userStyle）
  const US = userStyle(h), dr = US.drive, sx = dx + rx*.5 + rz/length*US.side*1.7, sz = dz + rz*.5 - rx/length*US.side*1.7, sw = dr * Math.abs(US.side);
  const trySpot = (x, z) => {
    if (Math.abs(z) > HZ - .42 || Math.abs(x) > HX - .55 || x * S.attack[t] < .8) return;
    let cost = .36 * hyp(x-base.x, z-base.z) + .09 * hyp(x-p.pos.x, z-p.pos.z);
    if (outside && !isThreeSpot(x, z, t)) cost += 1.8;
    if (prev && prev.h === h) cost += .18 * Math.min(3, hyp(x-prev.x, z-prev.z));
    const u = clamp(((x-dx)*rx + (z-dz)*rz) / Math.max(.01, len2), 0, 1);
    const lane = hyp(x-dx-u*rx, z-dz-u*rz);
    if (u > .05 && !h.post) cost += 1.7 * (1+.4*dr) * Math.max(0, 2.35+.8*dr-lane);
    if (sw > .1 && !h.post) cost += 1.6 * sw * Math.max(0, 2.3-hyp(x-sx, z-sz));
    // A free corner on the far side can still require crossing in front
    // of the ball. Price the crossing itself, including diagonal drives.
    if (drive && Math.abs(from)>.25) {
      const to = ((z-dz)*rx - (x-dx)*rz)/length;
      if (from*to<0) {
        const at = lerp(ahead, ((x-dx)*rx + (z-dz)*rz)/length, from/(from-to));
        if (at>-.4 && at<length+.8) cost += 5.5*drive;
      }
    }
    for (const q of mates) {
      if (q === p) continue;
      const s = q.space, radius = q === h ? hr : 3.15;
      let d = hyp(x-q.pos.x-q.vel.x*.26, z-q.pos.z-q.vel.z*.26);
      if (q !== h && s && s.h === h && s.until > now) d = Math.min(d, hyp(x-s.x, z-s.z));
      cost += 2.2 * Math.max(0, radius-d) ** 2;
    }
    for (const q of opp(p)) cost += .75 * Math.max(0, 1.55-hyp(x-q.pos.x, z-q.pos.z));
    if (need) {
      const ex = x-dx, ez = z-dz, el = hyp(ex, ez) || 1; let block = 0, room = 4;
      for (const q of D5) { const qx = q.pos.x+q.vel.x*.2-dx, qz = q.pos.z+q.vel.z*.2-dz, k = (qx*ex+qz*ez)/el; room = Math.min(room, hyp(qx-ex, qz-ez)); if (k > .6 && k < el-.4) block = Math.max(block, 1-smooth(.45, 1.0, Math.abs(qx*ez-qz*ex)/el)); }
      cost += need * (1.3 * Math.max(0, 2.3-room) + 1.9 * block + .12 * Math.max(0, el-7.5));
    }
    if (vis && cost < best) cost += vis * (6 * spotOdds(h, x, z, own, p.scale) + .15 * Math.max(0, hyp(x-hx, z-hz)-7.5));
    if (cost < best) { best = cost; X = x; Z = z; }
  };
  trySpot(base.x, base.z);
  for (const [u,v] of SUPPORT) trySpot(bx - S.attack[t]*u, v);
  if (vis > .5) for (const [u,v] of ARC) trySpot(bx - S.attack[t]*u, v);
  if (need > .3 || valve) for (const a of [-2.1, -1.4, -.7, .7, 1.4, 2.1]) trySpot(dx - Math.cos(a)*S.attack[t]*-4.2, dz + Math.sin(a)*4.2);   // 他身邊四公尺的一圈：過來接應
  return p.space = { x: X, z: Z, h, driving: drive>.35, until: now + .28 + .02*p.idx, run: base.run || valve, snug: vis > .3 && !outletOf(h, p) };   // snug：只差半步也要走，不然人站在防守者正後面就不動了
}
const ARC = (() => { const L = []; for (let a = -78; a <= 78; a += 13) { const r = a*Math.PI/180; if (Math.abs(Math.sin(r)*7.75) < 7.1) L.push([Math.cos(r)*7.75, Math.sin(r)*7.75]); } return L; })();   // 三分線外一圈
const SUPPORT = [[8,0],[7.2,3.2],[7.2,-3.2],[5.1,5.9],[5.1,-5.9],[1.2,7.05],[1.2,-7.05],[2.1,3.6],[2.1,-3.6],[4.8,2.9],[4.8,-2.9]];

// 同時看切入方向、邊線和下一步的防守位置。橫移過頭就反切，封死兩側時拉開再投。
function driveGap(p, B) {
  let best = -Infinity, dir;
  for (const side of [-1, 1]) {
    const x = B.x*.8 - B.z*.6*side, z = B.z*.8 + B.x*.6*side;
    const X = p.pos.x + x*2, Z = p.pos.z + z*2;
    let gap = Math.min(2.5, HX-Math.abs(X), HZ-Math.abs(Z));
    for (const q of players) {
      if (q === p || !solid(q)) continue;
      const dx = q.pos.x + q.vel.x*.2 - p.pos.x, dz = q.pos.z + q.vel.z*.2 - p.pos.z;
      const u = clamp(dx*x + dz*z, .6, 2.35);
      gap = Math.min(gap, hyp(dx-u*x, dz-u*z));
    }
    if (gap > best) { best = gap; dir = { x, z, gap }; }
  }
  return dir;
}
function dribbleRead(p, nd, cd, d) {
  const B = toRim(p), dir = driveGap(p, B), advance = p.vel.x*B.x + p.vel.z*B.z;
  const closing = -(nd.vel.x*B.x + nd.vel.z*B.z);
  // 先看這個狀況下每一招有多合用（0～1），再乘上這個人多愛用、多會這一招（src/moves-bag.js）
  const bag = p.bag, last = p.lastMove === 'xover' && p.lastMoveT > 0, W = {
    stepback: d > 3.8 && d < 8 ? dir.gap < .55 && d < 7.3 ? 1 : bag.stepback > 1.4 && cd < 1.5 && dir.gap < 1.1 ? .45 : 0 : 0,
    behind: nd.action === 'steal' || cd < 1 && advance > 1.8 ? 1 : cd < 1.35 ? .35 : .1,
    spin: cd < 1.35 && dir.gap > .65 ? d < 5.3 && advance > .7 ? 1 : advance > .3 && d < 7.6 ? .3 : 0 : 0,
    cross: closing > 1.8 ? 1 : .35,
    hesi: cd > 1.42 && advance > 1.5 ? 1 : cd > 1.15 ? .35 : .1,
    dbl: last ? 1 : cd < 1.6 ? .35 : .15,
    xover: last ? .15 : .7,
  };
  // 招牌招式：狀況不算最合適，但做得出來，就比別人更常拿出來用
  const go = bag.go; if (go in W && (go !== 'stepback' || d > 3.8 && d < 8.4) && (go !== 'spin' || cd < 1.7 && dir.gap > .5 && d > 2)) W[go] = Math.max(W[go], .55);
  let kind = 'xover', sum = 0; for (const k in W) sum += W[k] = W[k] ** 1.3 * bag[k] * (p.lastMove === k && k !== 'xover' ? .55 : 1);
  let r = Math.random() * sum; for (const k in W) if ((r -= W[k]) <= 0) { kind = k; break; }
  if (kind === 'xover' && bag.dbl < .3 && (dir.x * Math.cos(p.facing) - dir.z * Math.sin(p.facing)) * (p.A.hand ? 1 : -1) < -.45) kind = 'hesi';   // 要往運球手那一側切時換手會變成連續換手兩次，長人不會那樣玩：頓一下直接壓過去
  doMove(p, kind, null, dir);
  if (kind !== 'stepback') p.plan = { k: 'drive', t: 1.3, sp: true };
}

// 過半場時原本退到最後的防守者若立刻折返追拖後的對位，會迎面
// 撞進持球人和主防者。先守罰球線內側，等隊友退回或對位跟上。
function transitionSafety(p,h) {
  const t=p.team;
  if(!h || h.team===t || !S.fc || S.trans?.team!==h.team || S.poss!==h.team ||
     S.defense[t]!=='man' || guardOf(h)===p || p.closeT>0 || p.rimT>0 ||
     p.dkeyT>1.4 || S.helpRot?.[t] || S.lowMan?.p===p || h.passTo)return null;
  const man=manOf(p), d=distB(h), depth=distB(p,h.team);
  if(!man || d<7 || depth>d-1.8 || distB(man)<d+2 ||
     S.screen[h.team]?.screener===man)return null;
  for(const q of teams[t]){
    if(q===p || !solid(q) || downed(q))continue;
    const r=distB(q,h.team);
    if(r<depth || (r===depth && q.idx<p.idx))return null;
  }
  const w=toWorld(h.team,3.4,clamp(.38*h.pos.z+.18*man.pos.z,-2,2));
  return {x:w.x,z:w.z,spd:1,sprint:depth>5,face:h};
}

// 回防時持球人和側翼會一起跑過中線。即使落點分開，沿直線追人也會
// 暫時擠在一起。先往自己負責的側翼斜跑，再轉回原路線，不改變跑速。
function wingRecovery(p,h,g) {
  const t=p.team;
  if(S.defense[t]!=='man' || S.poss!==h.team || guardOf(h)===p || p.closeT>0 ||
     (!S.fc && S.trans?.team!==h.team))return;
  const help=S.helpRot?.[t];
  if(help?.helper===p || help?.rot===p)return;
  const x=p.pos.x-h.pos.x,z=p.pos.z-h.pos.z;
  const depth=distB(h);
  if(x*x+z*z>20 || depth<5)return;
  const man=manOf(p);
  if(!man || man===S.screen[h.team]?.screener)return;
  const side=Math.sign(man.pos.z-h.pos.z);
  const retreat=S.trans?.team===h.team;

  // On the sideline the ball can run into a stationary off-ball defender.
  // The formation target is already clear, but braking for that target
  // leaves him beside the primary. Follow his assignment out of the lane.
  if(S.fc && !retreat && !h.passTo && !p.rimT && S.lowMan?.p!==p &&
     Math.abs(h.pos.z)>3.25 && x*x+z*z<14){
    const mx=man.pos.x-h.pos.x,mz=man.pos.z-h.pos.z,d=hyp(mx,mz);
    const nx=mx/(d||1),nz=mz/(d||1),along=x*nx+z*nz;
    const ahead=along+.29*((p.vel.x-h.vel.x)*nx+(p.vel.z-h.vel.z)*nz);
    const room=Math.min(3.24,d-.80);
    const weight=smooth(3.25,4.8,Math.abs(h.pos.z))*smooth(5,5.9,depth)*
      smooth(3,4.2,d)*smooth(.2,1.2,along)*smooth(3.7,2.8,hyp(x,z))*
      smooth(room+.15,room-.58,Math.min(along,ahead));
    const gap=hyp(mx-x,mz-z);
    if(weight>.01 && gap>.78){
      const speed=hyp(g.vx,g.vz);
      const stride=Math.max(speed,Math.min(4.4,(gap-.52)*3.9));
      const a=weight*smooth(.78,1.24,gap);
      g.vx=lerp(g.vx,(mx-x)*stride/gap,a);
      g.vz=lerp(g.vz,(mz-z)*stride/gap,a);
      g.hl=lerp(g.hl||.24,.14,a);
      g.tx=g.tz=null;
      return;
    }
  }
  if(depth<6)return;
  // 用半步後的跑位判斷對手是否正往底角拉開。
  const width=side*(man.pos.z-h.pos.z)+(retreat ? clamp((man.vel.z-h.vel.z)*side*.28,0,1.2) : 0),offset=side*z;
  if(width<3 || offset<-.7 || offset>3.2)return;
  // 保留退守籃下的最後一人，及正在繞開碰撞的急煞。
  const speed=hyp(g.vx,g.vz);
  if(speed<2.6 || g.vz*side<=0 || (g.tz!=null && side*(g.tz-h.pos.z)<2))return;
  const lead=offset+.28*(p.vel.z-h.vel.z)*side;
  const need=smooth(3,4.6,width)*smooth(-.7,.1,offset)*smooth(3.15,.55,lead)*
    smooth(4.45,2.7,hyp(x,z))*smooth(6,8.5,distB(h));
  const extra=(speed*.86-g.vz*side)*need;
  if(extra<.04)return;
  const vz=g.vz+side*extra;
  if(retreat){
    // 分配既有跑速給側向，避免再正規化把要跨出去的半步吃掉。
    g.vx=Math.sign(g.vx)*Math.sqrt(Math.max(0,speed*speed-vz*vz));
    g.vz=vz;g.tx=g.tz=null;
    return;
  }
  const scale=speed/hyp(g.vx,vz);
  g.vx*=scale;g.vz=vz*scale;g.tx=g.tz=null;
}

// Predict where two teammates will meet before the overlap happens.
// The caller supplies desired velocity. Movement still goes through the
// normal acceleration, braking and foot-placement system.
function yieldLane(p,g) {
  const h=ball.holder;
  if(S.phase!=='live' || !h || isUser(p) || p===h || p.action ||
     p.oop || p.screening || p.scripted || downed(p) || p.keyT>1.3 || p.dkeyT>1.65)return;
  const t=p.team, attack=t===h.team, sc=S.screen[t], off=S.off?.[t];
  if(!attack)wingRecovery(p,h,g);
  if(!S.fc)return;
  const priority=attack ? p.cutting>0 || sc?.screener===p || off?.run===p : guardOf(h)===p || S.helpRot?.[t]?.helper===p;
  let dx=0,dz=0;
  for(const q of teams[t]){
    if(q===p || !solid(q) || downed(q) || q.boxing===p || p.boxing===q)continue;
    // Partners in a screen, curl or handoff need to get shoulder to shoulder.
    if(attack && ((sc?.screener===p && sc.handler===q) ||
       (off && ((p===off.run && q===off.big) || (p===off.big && q===off.run))) ||
       (q===h && h.passTo===p)))continue;
    if(priority && (attack || guardOf(h)!==q))continue;
    const x=p.pos.x-q.pos.x,z=p.pos.z-q.pos.z,r2=x*x+z*z;
    if(r2>14)continue;
    const vx=g.vx-q.vel.x,vz=g.vz-q.vel.z;
    const eta=clamp(-(x*vx+z*vz)/(vx*vx+vz*vz+.01),0,.47);
    let nx=x+eta*vx,nz=z+eta*vz;
    const dist=hyp(nx,nz),min=attack?(q===h?2.45:2.18):1.5;
    if(dist>=min)continue;
    // For a head-on crossing choose opposite shoulders, with a stable tie.
    if(dist<.52 && eta>0){
      const sign=nx*vz-nz*vx<-.05?-1:1;
      nx+=vz*sign*.16;nz-=vx*sign*.16;
    }
    const w=(min-dist)*(1-eta*.85)*(attack?2.7:2.05)/(hyp(nx,nz)||1);
    dx+=nx*w;dz+=nz*w;
  }
  const m=hyp(dx,dz),limit=attack?3.5:2.4;
  const gain=m>.045?Math.min(1,limit/m):0;
  let x=g.vx+gain*dx,z=g.vz+gain*dz;

  // Brake a teammate's lateral step before he enters the lane. Preserve
  // his longitudinal run and leave screens, cuts and lob routes alone.
  const drive=attack && !priority && off?.big!==p ? drivePressure(h) : 0;
  if(drive){
    const rx=basketX(t)-h.pos.x,rz=-h.pos.z,d=hyp(rx,rz);
    const ux=rx/d,uz=rz/d;
    const px=p.pos.x-h.pos.x,pz=p.pos.z-h.pos.z;
    const along=px*ux+pz*uz;
    if(d>2 && along>0 && along<d+.4){
      const cross=pz*ux-px*uz;
      const side=Math.abs(cross)>.12?Math.sign(cross):Math.sign(z*ux-x*uz) || (p.idx%2?1:-1);
      const nx=-uz*side,nz=ux*side;
      const out=x*nx+z*nz;
      const width=Math.min(2.1,1.45+.36*along);
      const room=cross*side + Math.min(0,p.vel.x*nx+p.vel.z*nz)*.18;
      const minimum=clamp((width-room)*2.8,-6.2,3.35);
      const brake=drive*smooth(0,.7,along)*Math.max(0,minimum-out);
      x+=nx*brake;z+=nz*brake;
    }
  }
  if(hyp(x-g.vx,z-g.vz)<.045)return;
  const scale=Math.min(1,Math.max(hyp(g.vx,g.vz),limit)/(hyp(x,z)||1));
  g.vx=x*scale;g.vz=z*scale;g.tx=g.tz=null;
}

// Select help and the next rotation together. The primary defender owns
// the ball. A weak-side big can step in without leaving a corner shooter
// if the next closest defender can still split the two passing lanes.
function helpAssignment(h){
  const team=1-h.team,primary=guardOf(h);
  if(!primary || S.defense[team]==='zone' || !S.fc)return null;
  const d=distB(h),bx=basketX(h.team);
  const attack=((bx-h.pos.x)*h.vel.x-h.pos.z*h.vel.z)/Math.max(.2,d);
  const beaten=downed(primary) || distB(primary,h.team)>d+.6;
  const old=S.helpRot?.[team];
  if(d>4.2 && !(d<5 && (attack>1.65 || h.holdT>1.2)) && !(beaten && d<7.5) &&
      !(old?.handler===h && d<4.75))return null;
  let choice=null,best=Infinity;
  // 協防的人要去的那一點（籃框前 0.9～1.7 公尺、在持球人和籃框的連線上，跟 10c_plays.js 的 helpSpot 同一個算法）：誰離那裡近就誰去。
  // 原本量的是「持球人到籃框三分之一處」，他還在外線時會挑到側翼的人
  const reach=clamp(d-1.9,.9,1.7),spot={x:bx-(bx-h.pos.x)/(d||1)*reach,z:h.pos.z/(d||1)*reach};
  for(const q of teams[team]){
    if(q===primary || !solid(q) || downed(q) || isUser(q))continue;
    const man=manOf(q);
    const travel=hyp(q.pos.x+.19*q.vel.x-spot.x,q.pos.z+.19*q.vel.z-spot.z);
    const shooter=isThreeSpot(man.pos.x,man.pos.z,h.team) && man.three>.95;
    const guardRim=distB(man)<2.5 && man.canDunk;
    const stay=old?.handler===h && old.helper===q ? .9 : 0;
    const value=travel+(shooter?1.55:0)+(guardRim ? .82 : 0)-(q.role>=3 ? .45 : 0)-stay;
    if(value<best){choice=q;best=value}
  }
  if(!choice)return null;
  // After a user switch the helper may have inherited a different shooter.
  const man=manOf(choice);
  let rot=null,dist=Infinity;
  for(const q of teams[team]){
    if(q===primary || q===choice || !solid(q) || downed(q) || isUser(q))continue;
    const own=manOf(q);
    const cost=hyp(q.pos.x-man.pos.x,q.pos.z-man.pos.z)+.48*hyp(own.pos.x-man.pos.x,own.pos.z-man.pos.z)
      -(old?.rot===q ? .75 : 0);
    if(cost<dist){dist=cost;rot=q}
  }
  return {helper:choice,man,rot,handler:h};
}


// ================= 換防：協防之後的輪轉、快攻回防 =================
// 「誰防誰」記在對位表裡（S.dmap＝我方防守、S.dmapB＝對方防守：第 i 個人現在防對方第幾個；沒有表就是照位置對位），一律用 guardOf／manOf 查。
// 這個檔決定什麼時候改這張表：
//   一、對方把球傳出去的那一刻（rotateOnPass）。有人離開自己的人去補防之後，球分到被放掉的那個人手上時，離他最近的隊友去撲，補防的人改去顧那個隊友丟下的人。
//      原本每個人只認自己的對位：補防的人要從籃下一路跑回外線，到的時候對方已經出手了。
//   二、攻守轉換的那一刻（transMatch）。照每個人當下站的位置重新分配：擋得到球的人去擋球，不是「原本對位的那個人」從後面追。
// 玩家操作的人不會因此被換掉（控制權不變）；他還在顧自己的人時，那個人也不會被分給別人。

const PERM5 = (() => { const out = [], a = [0, 1, 2, 3, 4], f = k => { if (k === 5) { out.push(a.slice()); return; } for (let i = k; i < 5; i++) { [a[k], a[i]] = [a[i], a[k]]; f(k + 1); [a[k], a[i]] = [a[i], a[k]]; } }; f(0); return out; })();

// 跑到離 (x, z) 剩 r 公尺要幾秒：起步加速每秒約 6 公尺，正往那邊跑就快，往反方向跑要先煞住
function eta(q, x, z, r = 0) {
  const dx = x - q.pos.x, dz = z - q.pos.z, l = hyp(dx, dz); let d = l - r; if (d <= 0) return 0;
  const a = 6, vm = RUN * SPRINT * q.spd * 0.96; let v = clamp((q.vel.x * dx + q.vel.z * dz) / l, -5, vm), t = 0.12;
  if (v < 0) { t += -v / a; d += v * v / (2 * a); v = 0; }
  const d1 = (vm * vm - v * v) / (2 * a); t += d < d1 ? (Math.sqrt(v * v + 2 * a * d) - v) / a : (vm - v) / a + (d - d1) / vm;
  return t + (downed(q) ? 1.3 : 0) + (q.landT > 0 ? 0.25 : 0) + (airborne(q) ? 0.4 : 0) + (q.slowT > 0 ? Math.min(0.6, q.slowT) : 0);
}

// 重新分配：need[j]＝對方第 j 個人現在該有人到的那一點 {x, z, r, w（多急）, t（第 i 個人要多久，不給就用跑到那一點的時間）}。
// 五個人的所有分法都算一遍，挑「急的地方先有人到」的；跟現在差不多就不動，免得換來換去
function assign(t, need, gain, free) {
  const cur = dmapOf(t) || [0, 1, 2, 3, 4], C = teams[t].map((q, i) => need.map((n, j) => {
    if (!free && isUser(q) && j !== cur[i] && eta(q, need[cur[i]].x, need[cur[i]].z, need[cur[i]].r) < 1.1) return 99;   // 玩家還在顧自己的人：不動他的
    const s = n.t ? n.t(q) : eta(q, n.x, n.z, n.r); return n.w * Math.pow(s, 1.6) + (j === cur[i] ? 0 : 0.1);
  }));
  const sum = m => m.reduce((a, j, i) => a + C[i][j], 0), now = sum(cur); let best = null, bc = now - gain;
  for (const m of PERM5) { const c = sum(m); if (c < bc) { bc = c; best = m; } }
  if (!best) return false;
  teams[t].forEach((q, i) => { if (best[i] !== cur[i]) { q.swAt = S.gameT; q.closeT = 0; q.d3o = null; } });
  if (t) S.dmapB = best.slice(); else S.dmap = best.slice();
  return true;
}

// 玩家自己上去守持球的人：其他四個電腦隊友馬上重新分剩下的四個人，離誰近就去顧誰，不會兩個人擠在球旁邊、另一個對手沒人守
function userTook(c, h) {
  const t = c.team, bx = basketX(h.team), old = manOf(c);
  const need = teams[h.team].map(m => { if (m === h) return { x: h.pos.x, z: h.pos.z, r: 1, w: 6, t: q => q === c ? 0 : 4 }; const d = distB(m); return { x: lerp(m.pos.x, bx, 0.12), z: m.pos.z * 0.88, r: 0.8, w: d < 4 ? 1.5 : d < 9.2 ? 1.1 + (m.three >= 0.95 ? 0.2 : 0) : 0.5 }; });
  if (!assign(t, need, -9, true)) { const n = t ? 'dmapB' : 'dmap', m = S[n] || (S[n] = [0, 1, 2, 3, 4]), g = guardOf(h), a = m[c.idx]; m[c.idx] = m[g.idx]; m[g.idx] = a; g.swAt = S.gameT; }
}
// 傳球出手的那一刻：接球的人最急，其他人照「離籃框多近、離球多遠」排
function rotateOnPass() {
  const ps = ball.state === 'pass' ? ball.pass : null; if (!ps || ps === S.rotP) return; S.rotP = ps;
  const to = ps.to; if (S.phase !== 'live' || !S.fc || !to || ps.lob || to.team !== S.poss) return;
  const t = 1 - to.team; if (S.defense[t] === 'zone') return;   // 區域聯防照區域站位
  const bx = basketX(to.team), cx = ps.tgt ? ps.tgt.x : to.pos.x, cz = ps.tgt ? ps.tgt.z : to.pos.z, g = guardOf(to), cd = hyp(bx - cx, cz) || 1;
  if (g && eta(g, cx + (bx - cx) / cd * 0.9, cz - cz / cd * 0.9, 0.4) < (ps.T || 0.35) + 0.25) return;   // 原本防他的人球到之後 0.25 秒內就到得了：不換。一般外線傳導每傳一次就換一次的話，看起來像大家在亂跑
  const need = teams[to.team].map(m => {
    const px = m === to ? cx : m.pos.x + m.vel.x * 0.3, pz = m === to ? cz : m.pos.z + m.vel.z * 0.3, dx = bx - px, dz = -pz, d = hyp(dx, dz) || 1;
    if (m === to) return { x: px + dx / d * 0.9, z: pz + dz / d * 0.9, r: 0.25, w: 2.4 };
    const far = hyp(px - cx, pz - cz), sag = d < 3.5 ? 0.25 : clamp(0.045 * far, 0.12, 0.42);   // 離球越遠可以縮得越進來
    return { x: px + dx * sag, z: pz + dz * sag, r: 0.7, w: d < 3.5 ? 1.5 : clamp(1.05 - 0.06 * far, 0.4, 0.8) };
  });
  assign(t, need, 0.3);
}

// 攻守轉換：p 剛把球搶過去往前場跑。擋球的人＝在他到籃下之前最早擋得到他前面的那個；其他人照各自要跑去的路線分
const laneEnd = (t, m) => { const R = transRoles(t, ball.holder); if (!R || !R.has(m)) return null; const k = R.get(m), hs = S.trans.side || 1; return k < 2 ? toWorldZ(t, 1.5, (k ? 1 : -1) * 6.7) : k === 2 ? toWorldZ(t, 1.2, -hs) : toWorldZ(t, 8.2, -hs * 2.8); };
function transMatch(p) {
  const t = 1 - p.team, bx = basketX(p.team), s = S.attack[p.team], hd = distB(p), ux = (bx - p.pos.x) / (hd || 1), uz = -p.pos.z / (hd || 1), V = 5.2;
  const stop = q => { const T = hd / V + 0.35; for (let k = 0.25; k < T; k += 0.15) { const l = Math.max(0, k - 0.35) * V + 1.1; if (l > hd - 0.8) break; if (eta(q, p.pos.x + ux * l, p.pos.z + uz * l, 0.35) <= k) return k; } return T + 0.8 + 0.35 * eta(q, bx - s * 1.5, 0); };
  const LN = [[7.6, 0], [1.6, 6.4], [1.6, -6.4], [6.8, 3.4], [1.3, 0.8]];   // 跟 offenseSpot 快攻的跑位同一組
  assign(t, teams[p.team].map(m => {
    if (m === p) return { x: p.pos.x + ux * 1.1, z: p.pos.z + uz * 1.1, r: 0.3, w: 2, t: stop };
    const g = laneEnd(p.team, m) || toWorld(p.team, LN[m.idx][0], LN[m.idx][1]), ex = g.x - m.pos.x, ez = g.z - m.pos.z, e = hyp(ex, ez) || 1, k = Math.min(1, 9 / e), x = m.pos.x + ex * k, z = m.pos.z + ez * k;   // 一秒半後大概在哪
    return { x: lerp(x, bx, 0.3), z: z * 0.7, r: 0.8, w: distB(m) < hd - 1 ? 1.1 : 0.55 };
  }), 0.3, true);   // 這一刻玩家本來就要接手防持球人的那個，不用保留他原本操作的人
}

// 回防狀態 S.back：從攻守轉換開始，到「球被擋下來、人也都退到球前面」為止。
// 不能用進攻那邊的快攻計時 S.trans（只有 4.5 秒）：長人自己運球過半場就要四秒多，時間一到守籃下的人跟著自己的人跑出去，籃下又空了
function backState(dt) {
  const B = S.back; if (!B) return;
  if (S.phase !== 'live' || S.poss !== B.team || S.gameT - B.t0 > 10) { S.back = null; return; }
  const h = ball.holder; if (!h || h.team !== B.team) return;
  const bx = basketX(B.team), hd = distB(h), into = ((bx - h.pos.x) * h.vel.x - h.pos.z * h.vel.z) / (hd || 1), g = guardOf(h);
  const n = teams[1 - B.team].filter(q => solid(q) && !downed(q) && distB(q, B.team) < hd - 0.3).length;
  const set = S.fc && into < 3 && n >= 4 && g && distB(g, B.team) < hd && hyp(g.pos.x - h.pos.x, g.pos.z - h.pos.z) < 2.8;   // 光是有人在他前面倒退跑不算擋住，要他真的慢下來
  B.q = set ? (B.q || 0) + dt : 0; if (B.q > 0.25) S.back = null;   // 之後由弱側低位（pickLow）接手
}

// 對方快攻時各自該去哪（回傳 null＝照平常防守站位）：
//   擋球的人被甩在後面：不跟在屁股後面追，直接往他和籃框之間的前面跑。
//   離自己籃框最近的隊友守籃下，一直到回防結束。
//   其他人還沒退到球前面就先往籃下跑，到了再去找自己的人。
function transSpot(p) {
  const T = S.back, t = p.team, o = 1 - t; if (!T || T.team !== o) return null;   // 區域聯防也一樣先退回來，退到球前面才去站區域
  const h = ball.holder && ball.holder.team === o ? ball.holder : null, B = (h || ball).pos, bx = basketX(o), s = S.attack[o], rd = q => hyp(q.pos.x - bx, q.pos.z), hd = hyp(B.x - bx, B.z), g = h ? guardOf(h) : null, L = hd || 1, ux = (B.x - bx) / L, uz = B.z / L;
  if (p === g) {
    if (rd(p) < hd - 0.5) return null;
    const k = clamp(0.3 + 0.08 * (rd(p) - hd), 0.3, 0.6); return { x: lerp(B.x, bx, k), z: B.z * (1 - k), spd: 1, sprint: true, run: true, face: h };
  }
  let last = null, ld = 99; for (const q of teams[t]) { if (q === g || isUser(q) || !solid(q) || downed(q) || q.closeT > 0) continue; const d = rd(q) - (T.rim === q ? 1.5 : 0); if (d < ld) { ld = d; last = q; } }
  T.rim = last;
  if (p === last) {
    const r = clamp(0.9 + 0.09 * hd, 1.2, 2.2), x = bx + ux * r, z = uz * r, e = hyp(x - p.pos.x, z - p.pos.z); return { x, z, spd: 1, sprint: e > 1.2, run: e > 0.6, face: h };   // 球還遠就站在框前兩公尺，越近退得越靠框
  }
  if (!pressing(t) && rd(p) > hd - 0.6) { const m = manOf(p);
    // 籃下和球前面已經有兩個人了：不再往禁區擠，直接跑去自己人和籃框中間。原本退守的人全擠進禁區，跟在後面的射手接到球時身邊四公尺沒有人
    if (!globalThis.OLDBREAK && S.defense[t] === 'man' && teams[t].filter(q => q !== p && solid(q) && !downed(q) && rd(q) < hd - 0.6).length >= 2) { const k = clamp(0.3 - 0.012 * rd(m), 0.14, 0.26), mx = m.pos.x + m.vel.x * 0.35, mz = m.pos.z + m.vel.z * 0.35; return { x: lerp(mx, bx, k), z: mz * (1 - k), spd: 1, sprint: true, run: true, face: h }; }
    return { x: bx - s * 2.6, z: clamp(m.pos.z * 0.3, -2.2, 2.2), spd: 1, sprint: true, run: true, face: h }; }
  return null;
}

// 自己隊出手的時候：離籃框最遠的兩個外圍球員不等結果就先往回退，一個退到中線後面、一個退到弧頂外面，免得籃板一被抓走後場沒有人。
// 出手的人、玩家操作的人、去搶籃板的長人、以及球就掉在身邊的人不算
function getBack(p) {
  if (S.phase !== 'live' || S.poss !== p.team || !S.fc || ball.holder || p.role >= 3 || isUser(p)) return null;
  const sh = ball.shot; if (!sh || sh.kind === 'ft' || sh.shooter === p || !(ball.missed || (ball.state === 'shot' && sh.t > 0.12))) return null;
  const r = q => distB(q), L = teams[p.team].filter(q => q !== sh.shooter && q.role < 3 && !isUser(q) && solid(q) && !downed(q) && r(q) > 4.2).sort((a, b) => r(b) - r(a)), i = L.indexOf(p);
  if (i < 0 || i > (clubAI(p.team).glass ? 0 : 1)) return null;   // 搶籃板的球隊只留一個人回防：搶得多，也比較容易被快攻
  const w = toWorld(p.team, i ? 9.8 : 14.2, clamp(p.pos.z * 0.45, -3.2, 3.2)), e = hyp(w.x - p.pos.x, w.z - p.pos.z);
  return { x: w.x, z: w.z, spd: i ? 0.8 : 1, sprint: !i && e > 2 };
}

// 有人去補防時，離「被放掉的那個人」最近的隊友先往他那邊靠（站在他和自己的人中間），球真的傳過去才換防
function rotFor(h, helper, old) {
  const man = manOf(helper), prim = guardOf(h); let rot = null, best = 99;
  for (const q of teams[helper.team]) { if (q === prim || q === helper || !solid(q) || downed(q) || isUser(q)) continue; const own = manOf(q), c = hyp(q.pos.x - man.pos.x, q.pos.z - man.pos.z) + 0.48 * hyp(own.pos.x - man.pos.x, own.pos.z - man.pos.z) - (old && old.rot === q ? 0.75 : 0); if (c < best) { best = c; rot = q; } }
  return rot;
}

// 進攻時防自己的人離開去協防、或站得太遠：不站在原地等，趁籃下沒人往裡切要球。
// 射手站在三分線外就多半留著等球（切進去反而把防守的人帶進禁區）；路上或籃下有人等著就不切；其他條件跟一般空切一樣（canCut：同時只有一個人切、持球人沒有在攻籃框、沒有正在跑的掩護）
function freeCut(p, dt) {
  const h = ball.holder; if (!h || h === p || h.team !== p.team || !S.fc || S.play[p.team] === 'post' || p.vcutT > 0 || p.cutting > 0 || p.post || isUser(p)) return;
  const d = distB(p); if (d < 3.6 || nearestOpp(p)[1] < 2.4) { p.freeT = 0; return; }
  p.freeT = (p.freeT || 0) + dt; if (p.freeT < 0.35 || !canCut(p)) return;
  const ux = (basketX(p.team) - p.pos.x) / d, uz = -p.pos.z / d;
  for (const o of opp(p)) { if (downed(o)) continue; const ex = o.pos.x - p.pos.x, ez = o.pos.z - p.pos.z, t = ex * ux + ez * uz; if (t > 0.3 && t < d + 0.5 && Math.abs(ex * uz - ez * ux) < 1.2) return; }
  if (Math.random() < dt * (isThreeSpot(p.pos.x, p.pos.z, p.team) && p.three >= 0.95 ? 0.4 : 1.8)) { p.cutting = 1.6; p.cutSide = clamp(p.pos.z * 0.15, -1, 1); p.freeT = 0; }
}

// ================= 戰術本：一套一套寫好的進攻戰術 =================
// 訓練用：直接從前場開始一個回合（test/possessions.py）。t＝哪一隊進攻、df＝對方的防守、play＝指定跑哪一套（不給就照平常選）
function resetPossession(t, df, play) {
  if (ball.holder) releaseBall(ball.holder, 'dead');
  S.trap = S.ft = S.ib = S.next = S.rb = S.pendingFT = S.replay = S.goal = S.highlight = S.keepAfterFT = S.trans = S.back = null; S.screen = [null, null]; S.off = [null, null]; S.dmap = S.dmapB = null; S.book = [null, null]; S.cover = [null, null];
  CIN.p && (CIN.skip = true); ball.shot = ball.pass = null; ball.missed = ball.rimTouched = false; S.pendingEnd = false; S.runClock = false; S.teamFouls = [0, 0]; S.lateFouls = [0, 0]; S.quarter = 1; S.clock = 600; S.phase = 'live'; S.slowmo = 0;
  placeTeams(); const s = S.attack[t];
  for (const p of players) {
    p.sta = 1; p.st.pf = 0; p.post = p.plan = p.queue = p.mv = p.sbk = p.pre = p.appr = p.oop = p.dunk = p.boxing = p.ftSpot = p.scripted = p.passTo = null; p.fallen = false; p.cutting = p.vcutT = p.relocT = p.slowT = p.landT = p.closeT = p.contestT = p.rimT = p.keyT = p.dkeyT = p.noGrabT = p.moveCD = p.moveOn = p.biteT = p.triT = p.pumpT = 0; p.usedDrib = false; p.screening = false; p.cutT = rand(3, 7);
    const o = p.idx === 0 ? [9.3, 0] : SPOTS[p.idx], a = toWorld(t, o[0], o[1]); if (p.team === t) setPos(p, a.x + rand(-0.5, 0.5), a.z + rand(-0.5, 0.5), -s * Math.PI / 2);
    else { const bx = basketX(t); const k = p.idx === 0 ? 0.13 : 0.17; setPos(p, lerp(a.x, bx, k) + rand(-0.2, 0.2), a.z * (1 - k) + rand(-0.2, 0.2), s * Math.PI / 2); }
  }
  S.defense[1 - t] = df; const pg = teams[t][0]; S.poss = t; ball.pos.set(pg.pos.x, 1, pg.pos.z); ball.vel.set(0, 0, 0); ball.state = 'loose'; ball.lastTeam = t; giveBall(pg, 'pass');
  S.poss = t; S.fc = true; S.fcP = false; S.shotClock = 20; S.bcT = 0; S.trans = S.back = null; S.phase = 'live'; S.screenCD = [rand(0, 1.5), rand(0, 1.5)]; S.offCD = [rand(0, 1), rand(0, 1)]; S.bookAsk = play || null; pg.holdT = 0.6; pg.setCatch = null; pg.triT = 0; pg.openT = 0;
}
const BK = [2, 2];   // 兩隊各隔多久再跑下一套
const tuned = id => { const G = globalThis.THR, T = globalThis.TUNE_TRY && globalThis.TUNE_TRY[id] || TUNE[id] || {}; return { thr: (T.thr ?? G ?? 1.12) + (globalThis.DT_ || 0), k: T.k ?? 1, w: T.w || {} }; };
const bookOf = p => { const K = S.book && S.book[p.team]; return K && K.slot.get(p) ? K : null; };
const bookOn = t => !!(S.book && S.book[t]);
// 誰當什麼角色：射手找三分最準的、掩護的找最壯的長人
function castRoles(t, h) {
  const L = teams[t].filter(p => p !== h && !downed(p)); if (L.length < 4) return null; const bigs = L.slice().sort((a, b) => b.role - a.role), B = bigs[0], F = bigs[1], rest = L.filter(p => p !== B && p !== F).sort((a, b) => b.three - a.three); return { 1: h, S: rest[0], W: rest[1], B, F };
}
function pickPlay(t, h) {
  if (S.bookAsk) return BOOK[S.bookAsk] ? S.bookAsk : null; const df = S.defense[1 - t] === 'zone' ? 'zone' : 'man', fam = S.play[t], ace = starOf(t); let sum = 0; const L = [];
  for (const id in BOOK) { const P = BOOK[id]; if (!P.vs.includes(df)) continue; let w = (tuned(id).w[df] ?? 1) * (S.co && S.co.play[t][id] || 1); if (S.lastBook && S.lastBook[t] === id) w *= 0.35; if (fam === 'post' && ['cross', 'iso'].includes(id) || fam === 'pnr' && ['horns', 'side', 'spain'].includes(id) || fam === 'three' && ['floppy', 'stagger', 'swing', 'over'].includes(id)) w *= 2.2; if (id === 'iso' && Math.max(h.handle, h.slash ? 1.15 : 0) < 1.08) w *= 0.3; if (ace) w *= ace === h ? id === 'iso' ? 5 : ['horns', 'side', 'spain'].includes(id) ? 2.5 : 0.35 : ['floppy', 'stagger', 'over'].includes(id) ? 3 : 0.6; if (clubAI(t).big && ['cross', 'flex', 'high'].includes(id)) w *= 2.6; if (w > 0) { L.push([id, w]); sum += w; } }
  let r = Math.random() * sum; for (const [id, w] of L) if ((r -= w) <= 0) return id; return null;
}
// 有王牌的球隊：進了前場先把球交到他手上，一次進攻最多交兩次
function feedStar(t, h) {
  const q = starOf(t), F = S.star && S.star[t]; if (!q || q === h || !F || F.n > 1 || isUser(h) || S.bookAsk || h.A.bl.fly || h.holdT < 0.25 || q.action || airborne(q) || lateGame(t).eff < 6) return false;
  if (F.go == null) F.go = Math.random() < (F.n ? 0.5 : 0.92); if (!F.go) return false;   // 每次先決定這一波要不要找他
  const g = hyp(q.pos.x - h.pos.x, q.pos.z - h.pos.z); if (g < 1.8 || g > 10 || distB(q) > 10.5 || nearestOpp(q)[1] < 0.75 || !laneClear(h, q)) return false; F.n++; F.go = null; doPass(h, q); return true;
}
// 愛打低位的球隊（ai.big，而且這一波要打低位）：長人在籃下附近要到位置就先餵進去，一次進攻一次
function feedPost(t, h) {
  if (!goInside(t) || S.play[t] !== 'post' || !S.star || S.star[t].n > 0 || isUser(h) || S.bookAsk || h.A.bl.fly || h.holdT < 0.25 || lateGame(t).eff < 7) return false;
  let best = null, bv = -9; for (const q of teams[t]) { if (q === h || q.role < 3 || airborne(q) || q.action || distB(q) > 5.2 || !canFeed(h, q) || nearestOpp(q)[1] < 0.45) continue; const v = q.postA + 0.25 * Math.min(2, nearestOpp(q)[1]) - 0.08 * distB(q); if (v > bv) { bv = v; best = q; } }
  if (!best) return false; S.star[t].n = 9; best.postUp = S.gameT; doPass(h, best); return true;
}
function endBook(t, cd = 1.6) { const K = S.book && S.book[t]; if (!K) return; for (const p of K.slot.keys()) p.screening = false; S.book[t] = null; BK[t] = cd; (S.lastBook || (S.lastBook = []))[t] = K.id; }
const useBook = t => globalThis.NOBOOK !== t && globalThis.NOBOOK !== 2;
const place = (K, a) => toWorld(K.t, a[0], a[1] * K.m), nearTo = (p, w, r) => hyp(p.pos.x - w.x, p.pos.z - w.z) < r;
function enterStep(K, i) {
  K.i = i; K.st = K.P.steps[i]; K.sT = 0; K.set = false; const st = K.st; if (st.go) for (const s in st.go) K.at[s] = st.go[s]; K.pk = null;
  if (st.pick) { K.pk = { ...st.pick, stage: 'set', t: 0 }; K.at[st.pick.by] = [...st.pick.at, 'run']; }
  if (st.roll) K.at[st.roll] = [1.5, (K.at[st.roll][1] > 0 ? 1 : -1) * 1.2, 'run'];
  if (st.pnr) { const h = ball.holder, p = K.who[st.pnr]; if (h && p && !S.screen[K.t]) { const g = guardOf(h); if (g) { const lz = K.m * (st.side || 1); S.screen[K.t] = { screener: p, handler: h, stage: 'set', t: 0, side: lz, spot: V3(p.pos.x, 0, p.pos.z), pop: !!st.pop || p.three > 1.05 && Math.random() < 0.5, used: false, user: isUser(h), book: 1 }; } } }
}
function updateBook(dt) {
  coachTick();
  if (!S.star) S.star = [{ n: 0 }, { n: 0 }]; if (!S.book) { S.book = [null, null]; S.cover = [null, null]; }
  for (let t = 0; t < 2; t++) {
    if (S.poss !== t || !S.fc) { S.star[t].n = 0; S.star[t].go = null; } BK[t] -= dt; const h = ball.holder, K = S.book[t], live = S.phase === 'live' && S.poss === t && S.fc;
    if (!K) {
      if (!live || !h || h.team !== t || globalThis.NOBOOK === t || globalThis.NOBOOK === 2 || BK[t] > 0 && !S.bookAsk || h.role > 2 || h.post || h.action || h.holdT < 0.25 || distB(h) < 6 || (lateGame(t).eff < (S.bookAsk ? 9 : 11) && !(S.clock < 8.4 && S.shotClock > 6)) || lastShot(t) && !isUser(h) || S.trans && S.trans.team === t && S.trans.t > 1.5 || S.screen[t] || S.mode === 'practice' || S.mode === 'tutorial') continue;
      if (isUser(h) && !globalThis.UBOOK) continue;   // 玩家拿球時不跑寫好的戰術：他不知道現在在跑哪一套，看到的只是四個人自顧自地跑來跑去。改成看他在做什麼來配合（10i_mates.js）
      if (isUser(h) && h.holdT < 0.9) continue; const who = castRoles(t, h), id = who && pickPlay(t, h); if (!id) { BK[t] = 1; continue; }
      const P = BOOK[id], T = tuned(id), v1 = P.start[1][1], m = v1 ? (Math.abs(h.pos.z) > 1 ? Math.sign(h.pos.z) * Math.sign(v1) : Math.random() < 0.5 ? 1 : -1) : Math.random() < 0.5 ? 1 : -1, slot = new Map(); for (const s in who) slot.set(who[s], s);
      if (S.off) S.off[t] = null; for (const p of teams[t]) { p.cutting = p.vcutT = p.relocT = 0; p.space = null; }
      S.book[t] = { id, P, t, m, who, slot, at: { ...P.start }, thr: T.thr, k: T.k, T: 0, user: isUser(h) }; enterStep(S.book[t], 0); S.bookAsk = null; if (S.co) S.co.used[t] = id; continue;
    }
    K.T += dt; K.sT += dt; const st = K.st;
    if (!live || ball.state === 'loose' || ball.state === 'shot' || ball.missed || h && h.team !== t || S.shotClock < 4.5 || K.T > 15 || [...K.slot.keys()].some(p => !p.onCourt || downed(p))) { endBook(t, live ? 1.5 : 0.8); continue; }
    if (!h) continue;   // 球在飛
    if (!globalThis.NORELIEF && isUser(h) && h.usedDrib && !h.drib && h.holdT > 0.5) { endBook(t, 1.2); continue; }   // 玩家已經收球、不能再運：戰術停掉，大家過來接應
    if (isUser(h) && !globalThis.UBOOK) { endBook(t, 2); continue; }
    const s = K.slot.get(h);
    if (s !== st.ball) { const nx = K.P.steps.findIndex((q, i) => i > K.i && q.ball === s); if (nx === K.i + 1 || st.pass === s && nx > 0) { enterStep(K, nx); continue; } endBook(t, 2.2); continue; }   // 球跑到戰術以外的人手上：照平常打
    if (h.post && !st.post || ['shoot', 'layup', 'dunk'].includes(h.action)) { endBook(t, 1.5); continue; }
    // 無球掩護：掩護的人站定了，跑的人才出發
    if (K.pk) { const k = K.pk, a = place(K, k.at), by = K.who[k.by], fo = K.who[k.for]; k.t += dt; if (k.stage === 'set' && (nearTo(by, a, 0.55) || k.t > 1.3)) { k.stage = 'run'; k.t = 0; } else if (k.stage === 'run' && (nearTo(fo, place(K, k.to), 0.9) || k.t > 1.9)) { K.at[k.for] = k.to; K.pk = null; } }
    // 這一步做完了沒
    const T = (st.t || 1.5) * K.k * (K.user ? 1.5 : 1), sc = S.screen[t]; let done = K.sT > T;
    if (!done && K.sT > (st.min || 0.35)) {
      if (st.pnr) done = !sc || sc.stage === 'roll' || sc.stage === 'pop'; else if (st.pass || st.iso || st.post || st.drive) done = false; else if (st.pick) done = !K.pk; else if (!st.read || K.i === 0) done = Object.keys(K.at).every(q => q === st.ball || nearTo(K.who[q], place(K, K.at[q]), 1.1));
    }
    if (done) { if (K.i + 1 >= K.P.steps.length || st.pass && K.P.steps[K.i + 1].ball === st.pass) endBook(t, 1.2); else enterStep(K, K.i + 1); }
  }
}
// 沒球的人現在該站哪（offenseSpot 先問這裡）
function bookSpot(p) {
  const K = bookOf(p); if (!K || p === ball.holder) return null; const s = K.slot.get(p), sc = S.screen[p.team]; if (sc && sc.screener === p) return null;
  if (K.pk && K.pk.for === s) { const k = K.pk; if (k.stage === 'set') { const w = place(K, K.at[s]); return { ...w, run: false }; } const a = place(K, k.at), b = place(K, k.to), past = (p.pos.x - a.x) * (b.x - a.x) + (p.pos.z - a.z) * (b.z - a.z) > -0.1; if (past) return { ...b, run: true }; const dx = b.x - a.x, dz = b.z - a.z, l = hyp(dx, dz) || 1, sd = Math.sign((p.pos.x - a.x) * -dz + (p.pos.z - a.z) * dx) || 1; return { x: a.x - dz / l * 0.62 * sd, z: a.z + dx / l * 0.62 * sd, run: true }; }   // 貼著掩護的人的肩膀過去
  const a = K.at[s]; if (!a) return null; const w = place(K, a); return { ...w, run: a[2] === 'run' || hyp(w.x - p.pos.x, w.z - p.pos.z) > 3.2 };
}
const bookScreening = p => { const K = bookOf(p); return !!(K && K.pk && K.pk.by === K.slot.get(p) && K.pk.stage === 'run'); };
// ================= 每個選擇值幾分（期望得分） =================
// 切進去值幾分：我到籃下要多久，跟每個防守者趕到籃框前一步要多久比。比我早到的人越多越不划算；正前方有人站著也扣
function driveWorth(p, d) {
  if (d < 1.2) return 0; const bx = basketX(p.team), ux = (bx - p.pos.x) / d, uz = -p.pos.z / d, rx = bx - ux * 1.0, rz = -uz * 1.0, T = eta(p, rx, rz, 0.3) + 0.1; let a = 0, b = 0, front = 0;
  for (const q of opp(p)) {
    if (downed(q)) continue; const ex = q.pos.x - p.pos.x, ez = q.pos.z - p.pos.z, along = ex * ux + ez * uz, lat = Math.abs(ex * uz - ez * ux);
    if (along > 0.15 && along < 2.0 && lat < 1.0) front = Math.max(front, smooth(1.0, 0.3, lat) * (q.slowT > 0 ? 0.35 : 1));
    if (along < 0.1) continue; const w = smooth(0, 1.2, T - eta(q, rx, rz, 0.8)); if (w > a) { b = a; a = w; } else if (w > b) b = w;
  }
  // 實測 600 次切入：這些條件幾乎預測不了結果，平均 1.2 分左右，所以只給小幅加減
  p.drvF = { a, b, front, T, d }; return clamp(1.2 - 0.05 * a - 0.08 * b - 0.05 * front + (p.slash ? 0.12 : 0) + (p.handle - 1) * 0.1, 0.8, 1.45);
}
// 傳給 q 值幾分：他接到後出手的期望分，扣掉被抄走的風險
function passWorth(p, q) {
  if(!passOption(q))return 0;
  const ax = p.pos.x, az = p.pos.z, tx = q.pos.x + q.vel.x * 0.35, tz = q.pos.z + q.vel.z * 0.35, dx = tx - ax, dz = tz - az, L = hyp(dx, dz) || 1; if (L > 13) return 0; let m = 9;
  for (const o of opp(p)) { const u = ((o.pos.x - ax) * dx + (o.pos.z - az) * dz) / L; if (u < 0.5 || u > L + 0.3) continue; m = Math.min(m, Math.abs((o.pos.x - ax) * dz - (o.pos.z - az) * dx) / L + Math.max(0, 0.5 - u / L) * 0.5); }
  return mateChance(p, q) - smooth(1.5, 0.6, m) * 0.4 - smooth(8, 13, L) * 0.12 - (globalThis.OLDCUT ? 0 : 1.2 * feedRisk(p, q));   // feedRisk：照真的球路算，會被抄的機會（10j_passcut.js）
}
// 校正用：起手那一刻看到的狀況（test/calibrate.py 拿來對照離手時實際的防守距離）
function calShot(p, d, three) { let first = 9, sp = 0; for (const q of opp(p)) { if (downed(q)) continue; const e = eta(q, p.pos.x, p.pos.z, 0.7); if (e < first) { first = e; sp = ((p.pos.x - q.pos.x) * q.vel.x + (p.pos.z - q.pos.z) * q.vel.z) / (hyp(p.pos.x - q.pos.x, p.pos.z - q.pos.z) || 1); } } const [n, c] = nearestOpp(p); return { k: 's', d, three, drib: p.drib || S.gameT - (p.pickAt ?? -9) < 0.6 ? 1 : 0, first, cd: c, sp, v: speedOf(p), rel: p.sh ? p.sh.R : 0, slow: n && n.slowT > 0 ? 1 : 0, prim: guardOf(p) === n ? 1 : 0, df: S.defense[1 - p.team] }; }
// 傳球：傳的那一刻看到的狀況 → 接到就投的話，離手時實際多空；中途被抄也記
function calPass(p, t) { const td = distB(t), fly = hyp(t.pos.x - p.pos.x, t.pos.z - p.pos.z) / 11; let first = 9; for (const q of opp(p)) if (!downed(q)) first = Math.min(first, eta(q, t.pos.x, t.pos.z, 0.7)); S.calP = { k: 'm', first, fly, od: nearestOpp(t)[1], td, t3: isThreeSpot(t.pos.x, t.pos.z, t.team), risk: mateChance(p, t) - passWorth(p, t), v: mateChance(p, t), to: t, t0: S.gameT, df: S.defense[1 - p.team] }; }
// 切入：決定往籃框攻的那一刻 → 接下來 3.2 秒內第一次出手（自己或分球出去）的期望分
function calDrive(p, d) { if (!globalThis.CAL || S.calD && S.calD.p === p && S.gameT - S.calD.t0 < 1.8) return; driveWorth(p, d); S.calD = { k: 'd', ...p.drvF, crowd: laneCrowd(p), cd: nearestOpp(p)[1], h: p.handle, sl: p.slash ? 1 : 0, p, t0: S.gameT, clock: S.shotClock, df: S.defense[1 - p.team] }; }
function calRelease(p, cd, prob, three, kind) {
  const M = S.calP, D = S.calD, v = prob * (three ? 3 : 2); if (M) { if (M.to === p && S.gameT - M.t0 < 1.9 && kind === 'jump') { const { to, t0, ...r } = M; globalThis.CAL.push({ ...r, cdR: cd, pr: prob, got: v }); } S.calP = null; }
  if (D) { if (D.p.team === p.team) { const { p: q, t0, ...r } = D; globalThis.CAL.push({ ...r, dt: S.gameT - t0, self: q === p ? 1 : 0, kind, out: S.gameT - t0 < 3.2 ? v : -1 }); } S.calD = null; }
}
function calTurn(p, how) { const D = S.calD, M = S.calP; if (D && D.p.team !== p.team) { const { p: q, t0, ...r } = D; if (how !== 'rebound') globalThis.CAL.push({ ...r, dt: S.gameT - t0, self: 0, kind: 'to', out: 0 }); S.calD = null; } if (M && M.to.team !== p.team) { const { to, t0, ...r } = M; if (how === 'steal' || how === 'loose') globalThis.CAL.push({ ...r, k: 'x' }); S.calP = null; } else if (M && M.to === p) globalThis.CAL.push({ k: 'o', risk: M.risk }); }
// 看一輪，回傳最值得的選擇
function bestChoice(p, d, cd, three, who) {
  const G_ = lateGame(p.team), pt = three ? 3 * G_.w3 : 2 * G_.w2, out = { k: null, v: 0, q: null }, star = starOf(p.team), big = goInside(p.team), share = clubAI(p.team).pass || 0;
  if (d < 8.8 && p.holdT > 0.16) { const near = d < 2.3, rd = near ? null : midrangeRead(p, ...nearestOpp(p), d, basketX(p.team)), v = shotProb(p, d, near ? contest(p)[1] : roomAtRelease(p), three, near ? 'layup' : 'jump') * (near ? 2 * G_.w2 : pt) + (rd === 'fade' ? (cd < 1.4 ? 0.12 : -0.06) + (p.bag.fade - 1) * 0.07 : rd === 'pull' ? (p.bag.pull - 1) * 0.07 : 0) + (p === star ? 0.24 : 0); if (v > out.v) { out.v = v; out.k = 'shoot'; } }
  for (const q of who) { if (!q || q === p || airborne(q) || q.action || (q.pos.x + q.vel.x * 0.45) * S.attack[q.team] < 0.5) continue; const direct = laneClear(p, q); if (!direct && !canFeed(p, q)) continue; const v = (direct ? passWorth(p, q) + share : mateChance(p, q) - 0.16) * (isThreeSpot(q.pos.x, q.pos.z, q.team) ? G_.w3 : G_.w2) + (q === star ? 0.17 : 0) + (big && q.role >= 3 && distB(q) < 4.6 ? 0.12 : 0); if (v > out.v + 0.02) { out.v = v; out.k = 'pass'; out.q = q; } }
  return out;
}
// 沒在跑戰術時也用同一套算法：每個選擇值幾分，跟「再等一下」比。時間越少，標準越低
const BAR = [[0, 0.5], [2.5, 0.72], [5, 0.95], [9, 1.08], [14, 1.18], [24, 1.24]];
function barAt(c) { let k = 0; while (k < BAR.length - 2 && c > BAR[k + 1][0]) k++; return lerp(BAR[k][1], BAR[k + 1][1], clamp((c - BAR[k][0]) / (BAR[k + 1][0] - BAR[k][0]), 0, 1)); }
// 傳導型的球隊：陣地戰還沒傳到三次以前，普通的機會先不投（籃下和快攻不算）
const moreMove = (p, d) => clubAI(p.team).pass && d > 3 && S.shotClock > 9 && !(S.trans && S.trans.team === p.team) ? 0.045 * Math.max(0, 3 - (S.passN || 0)) : 0;
// 傳導型的球隊（ai.pass）：球不黏手。接到球沒有馬上能投、能切的機會，就傳給下一個有空間的人；不馬上傳回去給剛剛傳給我的人。一次進攻最多這樣傳六次
function swingTo(p, d, cd, three) {
  const W = S.swing || (S.swing = { n: 0 }); if (W.t !== p.team || S.shotClock > W.c + 0.5) W.n = 0; W.t = p.team; W.c = S.shotClock;
  if (p.holdT < 0.2 || p.holdT > 3 || W.n > 5 || p.A.bl.fly || S.shotClock < 7 || S.bookAsk || d < 4 || S.trans && S.trans.team === p.team && S.trans.t > 1.5) return null;
  if ((S.passN || 0) > 2 && cd > 1.7 && d < 8.3 && shotProb(p, d, cd, three, 'jump') * (three ? 3 : 2) > 1.1 || rimOpen(p)) return null;
  let best = null, bv = 0.3; for (const q of teams[p.team]) {
    if (q === p || q === p.gotFrom && p.holdT < 1.2 || airborne(q) || q.action || !inFront(q.team, q.pos.x) || !canFeed(p, q)) continue; const g = hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z); if (g < 2.6 || g > 9.5) continue;
    const v = passWorth(p, q) + 0.08 * Math.min(2.5, nearestOpp(q)[1]) + (isThreeSpot(q.pos.x, q.pos.z, q.team) ? 0.1 : 0); if (v > bv) { bv = v; best = q; }
  }
  if (best) W.n++; return best;
}
function freeRead(p, d, cd, three) {
  if (p.triT > 0 && p.holdT < 0.3 || d > 9.2 && p.holdT < 0.3) return null; const G_ = lateGame(p.team), c = Math.min(G_.eff, S.trans && S.trans.team === p.team ? 12 : 24), bar = barAt(c) + (d < 3 ? 0 : G_.burn) + moreMove(p, d) + (globalThis.BAR_ || 0) - (p.openT > 0 ? 0.1 : 0), B = bestChoice(p, d, cd, three, teams[p.team]);
  if (B.v < bar || p.A.bl.fly) return null; if (B.k === 'shoot') { startShot(p); return p.drive; } if (B.k === 'pass' && S.gameT - (p.pasT || -9) > 0.5) { p.pasT = S.gameT; doPass(p, B.q); return p.drive; } return null;
}
// 電腦持球時照戰術做決定。回傳 null＝這一刻照平常的判斷
function bookHandler(p, d, cd, three) {
  const K = bookOf(p); if (!K || isUser(p)) return null; const st = K.st; if (st.ball !== K.slot.get(p)) return null; const bx = basketX(p.team), sc = S.screen[p.team], setT = K.sT;
  const wait_ = K.i === 0 || st.pnr && sc && sc.stage === 'set', used = st.pnr && sc && (sc.used || sc.stage !== 'set');   // wait_：還在就位、或等隊友來擋
  const mates = (st.read && setT > 0.2 ? st.read.map(x => K.who[x]) : []); if (used && sc.screener && (sc.stage === 'roll' || sc.stage === 'pop')) mates.push(sc.screener);
  if (setT > 0.2 && !wait_) for (const q of teams[p.team]) if (q !== p && !mates.includes(q)) mates.push(q);   // 戰術指定以外的人突然空了也看得到
  const bar = K.thr + moreMove(p, d) + (wait_ ? 0.22 : 0) - (st.last ? 0.08 : 0) - smooth(12, 5, lateGame(p.team).eff) * 0.22 + lateGame(p.team).burn, B = bestChoice(p, d, cd, three, mates);
  p.decT = used || st.drive ? 0.1 : p.decT;
  if (B.k === 'pass' && B.v > bar && !p.A.bl.fly) { doPass(p, B.q); return p.drive; }
  if (B.k === 'shoot' && B.v > bar) { startShot(p); return p.drive; }
  if (st.pass) { const q = K.who[st.pass], g = hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z), w = place(K, K.at[st.pass]); if (st.hand ? g < 1.5 : (nearTo(q, w, 1.4) || setT > 0.8) && laneClear(p, q) && !q.action) { doPass(p, q, st.hand ? 6 : 12.5); return p.drive; } if (st.hand) { p.drive = { x: p.pos.x, z: p.pos.z, spd: 0.2 }; return p.drive; } }
  if (st.post) { if (!p.post) enterPost(p); return null; }
  const dv = driveWorth(p, d) + (starOf(p.team) === p ? 0.12 : 0), F = p.drvF || {}, free_ = used || st.drive || st.iso || st.last || K.i === K.P.steps.length - 1, hot = d > 2.2 && dv > Math.max(bar - 0.1, B.v) && (free_ || F.front < 0.2 && F.a < 0.55 && cd > 0.9);   // 戰術還在跑的時候，只有前面真的空了才自己切
 
  if (st.pnr && wait_) { p.drive = { x: p.pos.x + Math.sin(S.gameT * 2.1 + p.num) * 0.22, z: p.pos.z + Math.sin(S.gameT * 1.6 + p.num) * 0.45, spd: 0.32 }; return p.drive; }
  if (st.pnr && sc && sc.stage === 'hold' && !sc.used) return null;   // 貼著掩護切過去（原本的判斷）
  if (globalThis.CAL && (hot || st.drive || st.iso)) calDrive(p, d);
  if (hot || st.drive || st.iso && (!p.plan || p.plan.t <= 0)) { p.plan = { k: 'drive', t: 1.0, sp: true }; p.burstT = Math.max(p.burstT || 0, 0.2); return st.iso ? null : attack(p, bx); }
  if (st.iso) return null;
  if (st.pnr && used) { const w = toWorld(p.team, clamp(d - 1.2, 4.6, 7.4), (p.pos.z > 0 ? 1 : -1) * clamp(Math.abs(p.pos.z), 0.6, 3.4)); p.drive = { x: w.x, z: w.z, spd: 0.6 }; return p.drive; }   // 沒有好機會：往肘區帶一步，把守的人拖住，不往外退
  const w = place(K, K.at[K.slot.get(p)]), e = hyp(w.x - p.pos.x, w.z - p.pos.z); p.drive = { x: w.x + Math.sin(S.gameT * 1.9 + p.num) * 0.25, z: w.z + Math.sin(S.gameT * 2.3 + p.num) * 0.35, spd: e > 1.2 ? 0.75 : 0.35 }; if (K.i === 0 && Math.abs(bx - p.pos.x) < 0.1) return null; return p.drive;
}
// 往籃框攻：正前方有人就從空的那一側繞
function attack(p, bx) {
  const s = S.attack[p.team], toB = new THREE.Vector3(bx - p.pos.x, 0, -p.pos.z).normalize(), nd = nearestOpp(p)[0]; let tx = bx - s * 1.0, tz = 0;
  if (nd) { const ex = nd.pos.x - p.pos.x, ez = nd.pos.z - p.pos.z, l = hyp(ex, ez) || 1; if (l < 1.6 && (ex * toB.x + ez * toB.z) / l > 0.72) { const g = driveGap(p, toB); tx = p.pos.x + g.x * 2.8; tz = p.pos.z + g.z * 2.8; } }
  p.drive = { x: clamp(tx, -HX + 0.6, HX - 0.6), z: clamp(tz, -HZ + 0.6, HZ - 0.6), sprint: true, spd: 1 }; return p.drive;
}

// 測試用：NOBOOK＝哪一隊不用戰術本、OLDDEF＝哪一隊用舊的防守（0、1；2＝兩隊），新舊對打比勝負
const fresh = t => globalThis.OLDDEF !== t && globalThis.OLDDEF !== 2;
// ================= 防守腳本：怎麼對付持球掩護 =================
// 沉退 drop：守掩護者的長人退在持球人和籃框之間，守持球人的人從掩護上面追；對手不會投三分時用。
// 延誤 hedge：長人跳出來站在持球人要去的那一側，逼他往外繞，等隊友追回來再回去找自己的人；對手會投時用。
// 換防 switch：兩個人直接互換對象；體型差不多、或進攻時間快到時用。
const swapDuty = (t, a, b) => { const k = t ? 'dmapB' : 'dmap', m = S[k] || (S[k] = [0, 1, 2, 3, 4]), x = m[a.idx]; m[a.idx] = m[b.idx]; m[b.idx] = x; a.swAt = b.swAt = S.gameT; a.closeT = b.closeT = 0; };
function pickCover(sc) {
  if (globalThis.COVER) return globalThis.COVER; const h = sc.handler, g = guardOf(h), b = guardOf(sc.screener); if (!g || !b || g === b) return 'drop';
  const gap = Math.abs(g.role - b.role), late = S.shotClock < 8, W_ = { drop: h.three < 0.95 ? 2.2 : 0.6, hedge: h.three >= 0.95 ? 1.8 : 0.6, switch: gap <= 1 ? 1.6 : gap === 2 ? 0.7 : 0.25 }; if (late) W_.switch += 1.2; if (sc.screener.three > 1.05) W_.switch += 0.6; { const cv = clubAI(g.team).cover; if (cv) for (const k in W_) W_[k] *= k === cv ? 3 : 0.45; }   /* 有些隊對付擋拆有固定的習慣（roster.js 的 ai.cover）：新竹直接換防、花蓮長人沉退 */ if (isUser(g) || isUser(b)) W_.switch = 0;
  let r = Math.random() * (W_.drop + W_.hedge + W_.switch); for (const k in W_) if ((r -= W_[k]) <= 0) return k; return 'hedge';
}
function screenCover(p) {
  if (!fresh(p.team)) return null;
  const h = ball.holder, o = 1 - p.team; if (!h || h.team !== o || S.phase !== 'live' || S.defense[p.team] === 'zone') return null; const sc = S.screen[o]; let C = S.cover && S.cover[p.team];
  if (sc && sc.handler === h && sc.stage === 'hold' && (!C || C.sc !== sc)) { (S.cover || (S.cover = [null, null]))[p.team] = C = { sc, k: pickCover(sc), g: guardOf(h), b: guardOf(sc.screener), t0: S.gameT, used: 0, big: sc.screener }; }
  if (!C || C.sc.handler !== h || S.gameT - C.t0 > 3.2) return null; if (p !== C.g && p !== C.b) return null;
  const bx = basketX(o), d = distB(h) || 1, ux = (bx - h.pos.x) / d, uz = -h.pos.z / d, hs = hyp(h.vel.x, h.vel.z), gd = hyp(C.g.pos.x - h.pos.x, C.g.pos.z - h.pos.z);
  if (!C.used && C.sc.used) C.used = S.gameT;
  if (C.k === 'switch') { if (C.used && !C.done && C.g && C.b) { C.done = 1; swapDuty(p.team, C.g, C.b); } if (C.done) return null; if (p === C.b) { const l = 1.5; return { x: h.pos.x + ux * l + C.sc.ox * 1.3, z: h.pos.z + uz * l + C.sc.oz * 1.3, face: h, run: true }; } return null; }
  if (p === C.g) { if (!C.used) return null; const lead = clamp(hs * 0.22, 0, 1); return { x: h.pos.x + h.vel.x / (hs || 1) * lead + ux * 0.75, z: h.pos.z + h.vel.z / (hs || 1) * lead + uz * 0.75, face: h, run: gd > 1.5 }; }   // 從掩護上面追，往他要去的地方抄過去
  if (C.k === 'drop') { if (!C.used && C.sc.stage === 'set') return null; const r = clamp(d * 0.52, 1.6, 4.4), rx = bx - ux * r, rz = -uz * r, m = C.big, md = distB(m); if (md < d - 0.6 && md < 3.2) return { x: lerp(rx, m.pos.x, 0.45), z: lerp(rz, m.pos.z, 0.45), face: h, run: true }; return { x: rx, z: rz, face: h, run: hyp(rx - p.pos.x, rz - p.pos.z) > 1.6 }; }
  // 延誤：守持球人的人追回來（1.3 公尺內、而且在前面）或拖太久就回去
  const back = gd < 1.25 && (C.g.pos.x - h.pos.x) * ux + (C.g.pos.z - h.pos.z) * uz > 0.1; if (C.used && (back || S.gameT - C.used > 1.15)) { C.k2 = 1; } if (C.k2) return null;
  return { x: h.pos.x + ux * 0.75 + (C.sc.ox || 0) * 1.25, z: h.pos.z + uz * 0.75 + (C.sc.oz || 0) * 1.25, face: h, run: true };
}

// ================= 教練：發球戰術、破緊迫、最後一擊、比賽中的學習 =================
// 前場發球：四個人先站好隊形，球一到發球的人手上就開跑（資料在 playbook.js 的 IBOOK）
function ibPlan() {
  const ib = S.ib; if (!ib || !S.ibFront || S.mode === 'practice' || S.mode === 'tutorial' || globalThis.NOBOOK === ib.team || globalThis.NOBOOK === 2) return null; if (ib.play !== undefined) return ib.play;
  const at = Math.abs(ib.spot.x) > HX - 0.2 ? 'baseline' : 'side', L = teams[ib.team].filter(q => q !== ib.thrower && !downed(q)); if (L.length < 4) return ib.play = null; const ids = Object.keys(IBOOK).filter(k => IBOOK[k].at === at), id = pick(ids);
  L.sort((a, b) => a.role - b.role); return ib.play = { id, P: IBOOK[id], m: ib.spot.z >= 0 ? 1 : -1, who: { 1: L[0], S: L[1], F: L[2], B: L[3] }, slot: new Map([[L[0], '1'], [L[1], 'S'], [L[2], 'F'], [L[3], 'B']]) };
}
function ibSpot(p) {
  const K = ibPlan(), ib = S.ib; if (!K) return null; const s = K.slot.get(p); if (!s) return null; let a = K.P.start[s]; const t = ib.step === 'wait' && ib.at || ib.step === 'passed' ? ib.pt = (ib.pt || 0) + (p === K.who[1] ? S.dt || 0 : 0) : 0; if (t > 0) for (const [w, g] of K.P.go) if (t > w && g[s]) a = g[s];
  const u = Math.max(0.9, a[0]), w = toWorld(p.team, u, a[1] * K.m), d = hyp(w.x - p.pos.x, w.z - p.pos.z); return { x: w.x, z: w.z, spd: a[2] === 'run' || d > 3 ? 1 : 0.75, sprint: a[2] === 'run' && d > 1.4, run: true };
}
// 發球的人（電腦）看誰有機會：有好機會馬上給，沒有就給安全的人
function ibRead(th, t) {
  const K = ibPlan(); if (!K) return null; let best = null, bv = 1.18, safe = null, so = 0.9;
  for (const q of teams[th.team]) { if (q === th || q.action || !inboundOption(q)) continue; const L = hyp(q.pos.x - th.pos.x, q.pos.z - th.pos.z), open = nearestOpp(q)[1]; if (L < 1.6 || L > 12 || !laneClear(th, q)) continue; const v = passWorth(th, q); if (v > bv && open > 1.1) { bv = v; best = q; } const o = open + (q === K.who[K.P.safe] ? 0.8 : 0) - (L > 8 ? 0.6 : 0); if (o > so) { so = o; safe = q; } }
  return best || (t > 2.3 ? safe : null);
}
// ================= 全場緊迫 =================
// 只有對方從自己後場發球時才壓得成：發球那一刻就站好壓上去，三個人往前、兩個人留在後面顧籃下。
// 原本不管什麼時候都會壓，而且發球時五個人先退回前場，對方一接到球又全部折返衝回去；進攻方也四個人跟著跑回來，十個人擠在後場
const backIn = (o, x) => x * S.attack[o] < -1;
function pressing(t) {
  if (t < 0 || S.defense[t] !== 'press') return false; const o = 1 - t; if (S.poss !== o) return false;
  if (S.phase === 'dead') return !!S.next && S.next !== 'end' && !S.next.ft && S.next.team === o && backIn(o, S.next.x ?? 0);
  if (S.phase === 'inbound') return !!S.ib && S.ib.team === o && !S.ibFront;
  return S.phase === 'live' && !S.fc && !!S.prs && S.prs.t === t;
}
// 這一波的分工（發球開始時排好，中途不換）：進攻方 發球 T、接球 R、中圈接應 M，另外兩個留在前場；防守方 前三個壓上去，後兩個留守
function pressPlan(t) {
  const o = 1 - t, ib = S.phase === 'inbound' ? S.ib : null; if (S.prs && S.prs.t === t && (!ib || S.prs.ib === ib)) return S.prs;
  const A = teams[o], T = ib && ib.thrower, Rv = ib ? ib.receiver : A[0], rest = A.filter(q => q !== T && q !== Rv).sort((a, b) => a.role - b.role), M = rest[0];
  const D = teams[t].slice().sort((a, b) => a.role - b.role), g = guardOf(Rv), up = [g, ...D.filter(q => q !== g)].slice(0, 3);
  const K = { t, ib, T, R: Rv, M, up, back: D.filter(q => !up.includes(q)) }; if (ib) S.prs = K; return K;
}
// 對方發球前決定這一波要不要壓。電腦隊只在兩種時候壓：第四節末段落後，或是防守見長的球隊（roster.js 的 ai.press）在進球之後偶爾壓一波；壓完就回到原本的守法
function pressCall(next) {
  if (!next || next === 'end' || next.ft || S.pCalled === next || !(next.team >= 0)) return; S.pCalled = next; S.prs = null; const t = 1 - next.team; if (!(t === 1 || AUTO) || S.tacBy && S.tacBy[t] || LINK.vs) return;
  const B = S.defB || (S.defB = ['man', 'man']); if (S.defense[t] === 'press') S.defense[t] = B[t] === 'press' ? 'man' : B[t]; if (!backIn(next.team, next.x ?? 0)) return;
  const late = S.quarter >= 4 && S.clock < S.qlen * 0.3 && S.score[t] < S.score[next.team] - 2;
  if (late || next.live && S.clock > 12 && Math.random() < (clubAI(t).press || 0)) { B[t] = S.defense[t]; S.defense[t] = 'press'; if (t === 1 && !AUTO) cast(['press_t'], { team: 1, pri: 2, ttl: 5, cd: 80, cdk: 'def' }); }
}
function pressSpot(p) {
  const t = p.team, o = 1 - t, K = pressPlan(t), i = K.up.indexOf(p); if (i < 0) return null;   // 留在後面的兩個人照平常守
  const s = S.attack[o], h = ball.holder, live = S.phase === 'live', C = live ? h && h.team === o ? h : ball.state === 'pass' && ball.pass && ball.pass.to.team === o ? ball.pass.to : null : K.R, man = manOf(p); if (!C) return live ? null : undefined;
  const at = q => q.pos.x * s, prim = live ? guardOf(C) === p : i === 0, side = C.pos.z >= 0 ? 1 : -1, run = true;
  // 球已經過了他：不要留在後面追球，回去守籃下
  if (live && !prim && at(p) < at(C) - 0.8) return null;
  if (prim) return { x: C.pos.x + C.vel.x * 0.18 + s * (live ? 1.05 : 1.4), z: C.pos.z + C.vel.z * 0.18, face: h || C, run };
  if (live && h === C) {   // 包夾：球在邊線旁、離他夠近的那一個過去
    let q0 = null, qd = 5.5; for (const q of K.up) { if (guardOf(h) === q || downed(q) || at(q) < at(h) - 0.6) continue; const d = hyp(q.pos.x - h.pos.x, q.pos.z - h.pos.z); if (d < qd) { qd = d; q0 = q; } }
    if (q0 === p && (Math.abs(h.pos.z) > HZ - 3.2 || S.bcT > 5)) return { x: h.pos.x + s * 0.5, z: h.pos.z - side * 0.9, face: h, run };
  }
  if (man !== C && at(man) < 1.5 && at(man) > at(C) - 1 && man !== K.T) return { x: man.pos.x + (C.pos.x - man.pos.x) * 0.3, z: man.pos.z + (C.pos.z - man.pos.z) * 0.3, face: C, run };   // 自己的人也在後場：站在他和球中間，不讓他接
  const first = K.up.filter(q => q !== p && !(live ? guardOf(C) === q : q === K.up[0])).every(q => K.up.indexOf(q) > i);
  return { x: s * clamp(at(C) + (first ? 3.8 : 7.6), -9, first ? -1 : 1.4), z: C.pos.z * (first ? 0.15 : 0.35) - (first ? side * 1.2 : 0), face: C, run };
}
// 進攻方破緊迫：接球的人旁邊一個（發球的人踏進場就是）、中圈一個，另外兩個留在前場把防守拉開。已經在前場的人不用跑回來
function breakPress(p) {
  const t = p.team; if (S.poss !== t || !pressing(1 - t) || globalThis.NOBOOK === t || globalThis.NOBOOK === 2) return null;
  const K = pressPlan(1 - t), h = ball.holder, live = S.phase === 'live', C = live ? h && h.team === t ? h : ball.state === 'pass' && ball.pass ? ball.pass.to : null : K.R, s = S.attack[t]; if (!C || p === C || !live && (p === K.R || p === K.T)) return null;
  const at = C.pos.x * s, z = C.pos.z > 0 ? -1 : 1, deep = teams[t].filter(q => q !== K.T && q !== K.R && q !== K.M);
  if (p === K.M) return { x: s * (live ? clamp(at + 5.6, -4.5, 1.5) : -3), z: z * (live ? 0.8 : 1.8), run: true };
  if (p === K.T) return { x: s * Math.max(-HX + 1.2, at - (C === K.R ? 0.6 : 2.6)), z: clamp(C.pos.z + z * 5.4, -6.4, 6.4), run: true };
  if (p === K.R) return { x: s * clamp(at - (C === K.T ? -3 : 0.4), -HX + 1.2, 1.5), z: clamp(C.pos.z + z * 5, -6.4, 6.4), run: true };
  const i = deep.indexOf(p), w = toWorld(t, i ? 1.8 : 7.2, i ? z * 4.6 : -z * 5.6); return { x: w.x, z: w.z, run: true };
}
// 被兩個人夾：馬上找空的人傳
function beatTrap(p) { const n = opp(p).filter(q => !downed(q) && hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < 2.0).length; if (n < 2 || S.fc || p.holdT < 0.25) return null; let b = null, bo = 1.5; for (const q of teams[p.team]) { if (q === p || !laneClear(p, q) || hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z) > 13) continue; const o = nearestOpp(q)[1]; if (o > bo) { bo = o; b = q; } } return b; }
// 每一節最後一波：比賽時間比進攻時間短，領先、平手或只差一球就把時間磨掉，剩八秒才發動
const lastShot = t => S.clock > 8.2 && S.clock < 23 && S.clock <= S.shotClock + 0.6 && S.fc && !(S.quarter >= 4 && S.score[t] < S.score[1 - t] - 3);
// ---- 比賽中的學習：每回合結束記下這一波用哪招、對方哪種防守、拿幾分。有效的多用，被守死的少用；防守也一樣，失分多的守法就換掉 ----
function coachStart() { S.co = { pt: -1, s0: 0, used: [null, null], play: [{}, {}], def: [{}, {}] }; }
function coachTick() {
  if (!S.co) coachStart(); const C = S.co; if (S.poss === C.pt || S.poss < 0) return; const t = C.pt; if (t >= 0) {
    const pts = clamp(S.score[t] - C.s0, 0, 4), id = C.used[t], df = C.df || 'man'; if (id) { const M = C.play[t]; M[id] = clamp((M[id] ?? 1) * Math.exp(0.22 * (pts - 1.15)), 0.4, 2.4); for (const k in M) if (k !== id) M[k] += (1 - M[k]) * 0.04; }
    const R = C.def[1 - t], r = R[df] || (R[df] = { n: 0, p: 0 }); r.n = r.n * 0.96 + 1; r.p = r.p * 0.96 + pts;
  } C.pt = S.poss; C.s0 = S.score[S.poss]; C.used[S.poss] = null; C.df = S.defense[1 - S.poss];
}
// 換防守：平均失分低的守法機會大（各有 6 個回合份量的起始值，樣本少時不會亂跳）
function pickDefense(t) { const R = S.co ? S.co.def[t] : {}, pri = { man: [1.15, 1.9], zone: [1.22, 0.9 * (clubAI(t).zone ?? 1)] }; let sum = 0; const L = []; for (const k in pri) { const r = R[k] || { n: 0, p: 0 }, m = (r.p + pri[k][0] * 6) / (r.n + 6), w = pri[k][1] * Math.exp(-3.2 * (m - 1.15)); L.push([k, w]); sum += w; } let r = Math.random() * sum; for (const [k, w] of L) if ((r -= w) <= 0) return k; return 'man'; }

// ================= 記住玩家的習慣 =================
// 對方（電腦）會記得玩家怎麼打：愛往哪一側切、愛從哪個點投、常傳給誰、是不是老用同一招或一直假投，然後慢慢針對。
// 記在 SCM（自己這支手機，存起來下一場還記得）；連線的其他真人各記各的（humans[].sc）。
// 每記一筆，舊的就打一點折扣，所以換打法之後十幾球就會跟著改。用的地方一律先問 scoutRead(持球的人)，不是真人、或看得還不夠多就是 null。
const fresh3 = t => globalThis.OLD3 !== t && globalThis.OLD3 !== 2;   // 測試用：OLD3＝哪一隊用這一輪之前的打法
const scNew = () => ({ act: {}, sd: {}, sp: {}, to: {}, mv: {}, fk: {}, df: {}, xy: {} });
let SCM = Object.assign(scNew(), store.get('scout', null) || {});
for (const g in SCM) if (g !== 'xy' && g !== 'rd' && g !== 'us') for (const k in SCM[g]) SCM[g][k] *= 0.5; SCM.rd = SCM.us = null;   // 隔了一場：記得，但沒那麼肯定
const scoutSave = () => store.set('scout', { ...SCM, rd: null, us: null }), scoutReset = () => { SCM = scNew(); for (const h of humans) h.sc = null; };
const scMem = p => p === ctrl ? SCM : (h => h ? h.sc || (h.sc = scNew()) : null)(humans.find(q => q.p === p));
function scNote(p, g, k, keep = 0.94) { if (AUTO || S.mode === 'practice' || S.mode === 'tutorial' || !isUser(p)) return; const M = scMem(p); if (!M) return; const o = M[g]; for (const q in o) { o[q] *= keep; if (o[q] < 0.02) delete o[q]; } o[k] = (o[k] || 0) + 1; M.rd = M.us = null; }
const scSum = o => { let s = 0; for (const k in o) s += o[k]; return s; };
const scSpot = (x, z, t) => { const s = S.attack[t], a = Math.atan2(z * s, Math.max(0.2, BASKET_X - x * s)); return (isThreeSpot(x, z, t) ? 't' : 'm') + clamp(Math.round(a / 0.62), -2, 2); };   // 三分線外、線內各五個方位
// 記下出手的點（以籃框為準，兩邊半場通用），同一個方位取平均
function scShot(p, x, z, three) { const k = scSpot(x, z, p.team), s = S.attack[p.team], M = scMem(p); scNote(p, 'act', three ? 't' : 'm', 0.95); scNote(p, 'sp', k, 0.94); if (!M || AUTO) return; const u = BASKET_X - x * s, v = z * s, o = M.xy[k]; M.xy[k] = o ? [lerp(o[0], u, 0.3), lerp(o[1], v, 0.3)] : [u, v]; }
const SCW = { shade: 0.4, gap: 0, pack: 1, help: 1 };   // 各項針對的力道（test/user_habit.py 用隨機搭配測出來的：收縮、提早協防各少失 0.05 分左右，偏站太多反而沒用）
function scoutRead(p) {
  if (!p || !isUser(p) || AUTO || globalThis.NOSCOUT) return null; const M = scMem(p); if (!M) return null; if (M.rd) return M.rd;
  const lv = LINK.vs ? 1 : [0.35, 1, 1.2][S.diff] ?? 1, share = (o, k, n) => (o[k] || 0) / (scSum(o) + n), L = M.sd.l || 0, R = M.sd.r || 0; let top = null, tv = 0; for (const k in M.to) { const v = share(M.to, k, 3); if (v > tv) { tv = v; top = +k; } }
  let fav = null, fv = 0; const sn = scSum(M.sp) + 4; for (const k in M.sp) { const v = clamp((M.sp[k] / sn - 0.16) / 0.45, 0, 1) * lv; if (v > fv && M.xy[k]) { fv = v; fav = { k: v, u: M.xy[k][0], v: M.xy[k][1] }; } }
  const bias = (R - L) / (R + L + 2.5);
  return M.rd = { lv, side: Math.sign(bias) * Math.max(0, Math.abs(bias) - 0.18) / 0.72 * lv, drive: Math.max(0, share(M.act, 'd', 4) - 0.3) / 0.6 * lv, three: Math.max(0, share(M.act, 't', 4) - 0.25) / 0.6 * lv, hog: clamp((share(M.act, 'd', 4) - 0.42) / 0.4, 0, 1) * clamp(1.2 - 2.4 * share(M.act, 'p', 0.01), 0, 1) * lv, spots: M.sp, sn, fav,
    lob: clamp((share(M.act, 'l', 4) - 0.08) / 0.25, 0, 1) * lv, top: tv > 0.34 ? top : null, topK: clamp((tv - 0.3) / 0.45, 0, 1) * lv, fake: Math.max(0, share(M.fk, 'f', 3) - 0.18) / 0.6 * lv, mv: M.mv, mvn: scSum(M.mv) + 3, reach: share(M.df, 's', 4), leap: share(M.df, 'j', 4) };
}
// 隊友也認識玩家：同一份習慣拿來配合，不是拿來針對（0～1；看得還不夠多就接近 0）。
// three 愛投三分、drive 愛自己切、pass 愛傳球、side 愛往哪一側（+1 右、-1 左，照進攻方向看）
const NOSTYLE = { three: 0, drive: 0, pass: 0, side: 0 };
function userStyle(h) {
  if (!h || AUTO || globalThis.NOHABIT || !isUser(h)) return NOSTYLE; const M = scMem(h); if (!M) return NOSTYLE; if (M.us) return M.us;
  const A = M.act, n = scSum(A), c = smooth(2.5, 8, n), sh = k => (A[k] || 0) / (n || 1), L = M.sd.l || 0, R = M.sd.r || 0, b = (R - L) / (R + L + 2);
  return M.us = { three: c * smooth(0.22, 0.55, sh('t')), drive: c * smooth(0.28, 0.6, sh('d')), pass: c * smooth(0.3, 0.62, sh('p')), side: Math.sign(b) * smooth(0.15, 0.7, Math.abs(b)) };
}
// 這個點是不是他的熱點（0～1）
const scHot = (R, x, z, t) => R ? clamp(((R.spots[scSpot(x, z, t)] || 0) / R.sn - 0.16) / 0.45, 0, 1) * R.lv : 0;
const scMove = (R, kind) => R ? clamp(((R.mv[kind] || 0) / R.mvn - 0.34) / 0.5, 0, 1) * R.lv : 0;
// 每一格看真人持球：什麼時候從外圍開始往裡攻、切的是哪一側
function scoutTick() {
  if (AUTO || S.phase !== 'live' || !S.fc) return; const p = ball.holder; if (!p || !isUser(p) || S.poss !== p.team) return;
  const d = distB(p), bx = basketX(p.team); let T = p.scT; if (!T || T.c !== p.catchT) T = p.scT = { c: p.catchT, x: p.pos.x, z: p.pos.z, on: d > 5.8 };
  if (d > 7 && speedOf(p) < 1.2) { T.x = p.pos.x; T.z = p.pos.z; T.on = true; } if (!T.on || d > 5.2) return;
  const ux = bx - T.x, uz = -T.z, l = hyp(ux, uz) || 1, lat = ((p.pos.x - T.x) * uz - (p.pos.z - T.z) * ux) / l; T.on = false; scNote(p, 'act', 'd', 0.95); if (Math.abs(lat) > 0.45) scNote(p, 'sd', lat > 0 ? 'r' : 'l', 0.92);
}

// ================= 最後兩分鐘 =================
// 落後：算還差幾球、剩多少時間，決定要多快出手、要不要找三分；守的時候時間不夠就故意犯規停錶。領先：把進攻時間磨掉。每一節最後：來得及打兩波就早一點出手。
// 球隊的打法（roster.js 的 ai）：tempo 小＝早一點出手、三分看得比較重、空手切入比較勤；沒寫的隊伍就是一般打法
// 王牌單打的球隊（ai.star＝那位球員的 uid）：他在場上的話回傳他
const starOf = t => { const u = clubAI(t).star; return u && teams[t].find(p => p.uid === u && !downed(p)) || null; };
// 球隊的防守性格：line＝守外線和持球人的力道、paint＝守籃下的力道（0 普通、1 銅牆鐵壁、負的＝弱點）
const lineD = t => clubAI(t).line || 0, paintD = t => clubAI(t).paint || 0;
// 對手籃下弱：聰明的球隊會一直往裡面打。自己本來就靠長人的隊（ai.big）平常就這樣打
const goInside = t => !!clubAI(t).big || paintD(1 - t) < -0.5;
const clubAI = t => globalThis.NOCLUB === t || globalThis.NOCLUB === 2 ? {} : CLUBS[S.clubs[t]].ai || {};
const lateWin = () => Math.min(120, S.qlen * 0.4);
function lateGame(t) {
  const L = S.lateG || (S.lateG = []); if (L[t] && L[t].at === S.gameT) return L[t]; const o = L[t] = { at: S.gameT, eff: S.shotClock, hurry: false, burn: 0, w2: 1, w3: 1 }; { const A = clubAI(t); if (A.tempo) o.eff = Math.max(2.5, S.shotClock - (1 - A.tempo) * 26 * smooth(8, 16, S.shotClock)); if (A.tempo) o.burn = (A.tempo - 1) * 0.6; if (A.three) o.w3 = 1 + (A.three - 1) * 0.32; } if (!fresh3(t) || S.phase !== 'live' && S.phase !== 'inbound' || ['practice', 'tutorial', 'three', 'dunk'].includes(S.mode)) return o;
  const c = S.clock, d = S.score[t] - S.score[1 - t], used = 24 - S.shotClock;
  if (S.quarter >= 4 && c < lateWin()) {
    if (d < 0) {
      const need = Math.ceil(-d / 3), per = (c - (need - 1) * 7) / need;   // 每一波大概能用幾秒（中間要留給對方罰球、發球）
      if (need > 1 || c > 24) { if (per < 19) { o.eff = Math.min(o.eff, Math.max(2.4, per * 0.72 - used)); o.hurry = true; } }
      if (d === -3 && c < 13) o.w2 = 0.35; else if (need > 1 && c < 16 * need) { o.w3 = 1.14; o.w2 = c < 9 * need ? 0.86 : 0.95; }
    } else if (d > 0 && S.shotClock > 7 && c > 5) o.burn = 0.34 * smooth(7, 13, S.shotClock) * (d > 9 ? 0.6 : 1);
  }
  if (!o.hurry && o.burn <= 0 && c > 27 && c < 41 && c - S.shotClock > 4) { o.eff = Math.min(o.eff, Math.max(2.5, c - 30)); o.hurry = true; }   // 一節快結束：現在出手，等一下還拿得到最後一波
  return o;
}
// 守方要不要故意犯規：落後、對方可以把時間拖完、而且還追得上
function foulNow(t) {
  if (!(t === 1 || AUTO) || LINK.vs || !fresh3(t) || S.quarter < 4 || S.phase !== 'live' || S.poss !== 1 - t) return false; const c = S.clock, d = S.score[1 - t] - S.score[t]; if (d <= 0 || c < 1.2 || d > 3 + c / 3.6) return false;
  const need = Math.ceil(d / 3); return c - S.shotClock < 2.5 && c < 26 || need > 1 && c < Math.min(44, 13 * need);
}
function takeFoul(p) {
  const h = ball.holder; if (!h || h.team === p.team || !foulNow(p.team) || isUser(p) || !canAct(p) || p.stealCD > 0 || airborne(h) || ['shoot', 'layup', 'dunk'].includes(h.action)) return; const d = hyp(h.pos.x - p.pos.x, h.pos.z - p.pos.z); if (d > 1.25) return;
  p.stealCD = 1; p.action = 'steal'; p.actT = 0; const a = wrap(Math.atan2(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) - p.facing); p.stealHand = a > 0 ? 0 : 1; p.A.an.overlay('gst', { from: 15, to: 32, rate: 1.35, bones: 13, inT: 0.05, outT: 0.16, mir: p.stealHand === 0 }); if (Math.random() < 0.85) callFoul(p, h, 'reach');
}
// 領先三分、剩不到十秒：守三分線，不去補切入的人
const guardLine = t => fresh3(t) && S.quarter >= 4 && S.clock < 10 && S.score[t] - S.score[1 - t] === 3;
// 運球穿過人群：從旁邊經過的防守者伸手撥球（不是防他的那個人），一次切入最多撥一次
function digSteal(p, dt) {
  const h = ball.holder; if (!h || h.team === p.team || S.phase !== 'live' || !fresh3(p.team) || !h.drib || !S.fc || h.action || airborne(h) || guardOf(h) === p || !canAct(p) || p.stealCD > 0 || S.gameT - (h.digAt || -9) < 1.4 || speedOf(h) < 2.6) return; const dx = h.pos.x - p.pos.x, dz = h.pos.z - p.pos.z, d = hyp(dx, dz); if (d > 1.12 || d < 0.3) return;
  if (hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) > d + 0.12) return; h.digAt = S.gameT; if (Math.random() < 0.34 * (1 + 0.5 * lineD(p.team)) * p.def * D().steal) doSteal(p);   // 球在靠他這一側才撥得到
}

// ================= 手感燙就包夾 =================
// 玩家連續投進外線：電腦派第二個人上來一起守他，逼他把球傳出去。離開的那個隊友會空掉，傳得出來就有好機會（隊友也會過來接應，10d_spacing.js 的 ballNeed）。
// 難度低的對手不會這招；球一傳出去、他切進去、或過了兩秒多就解除，照 rotateOnPass 重新分對位
function heatNote(p, made, three) { if (p && isUser(p)) p.hotN = made ? Math.min(4, (p.hotN || 0) + (three ? 1 : 0.7)) : Math.max(0, (p.hotN || 0) - 1); }
function trapTick() {
  const h = ball.holder, T = S.trap;
  if (T) { if (h === T.on && S.phase === 'live' && S.fc && distB(h) > 4.4 && S.gameT - T.t0 < 2.6 && !downed(T.q) && !isUser(T.q)) return; S.trap = null; S.trapAt = S.gameT + rand(2.5, 5); }
  if (AUTO || !h || !isUser(h) || S.poss !== h.team || S.phase !== 'live' || !S.fc || (S.diff === 0 && !LINK.vs) || S.gameT < (S.trapAt || 0) || S.shotClock < 3 || S.clock < 4 || h.post || h.action || h.holdT < 0.35 || S.trans || S.defense[1 - h.team] === 'zone') return;
  const hot = h.hotN || 0, d = distB(h), sc = S.screen[h.team]; if (hot < 1.7 || d < 6 || d > 9.8 || sc && sc.stage !== 'set' || Math.random() > S.dt * (0.8 + 0.7 * (hot - 1.7))) return;
  const g = guardOf(h); let best = null, bc = 9; if (!g || isUser(g)) return;
  for (const q of teams[1 - h.team]) { if (q === g || isUser(q) || !canAct(q) || downed(q) || airborne(q)) continue; const m = manOf(q), w = trapSpot(h, g, q), e = eta(q, w.x, w.z, 0.3); if (e > 1.05 || !m) continue; const c = e + (distB(m) < 3.6 ? 0.9 : 0) + Math.max(0, m.three - 0.95) * (isThreeSpot(m.pos.x, m.pos.z, m.team) ? 1.6 : 0) + (q.role >= 4 ? 0.25 : 0); if (c < bc) { bc = c; best = q; } }
  if (best && bc < 1.5) S.trap = { on: h, q: best, t0: S.gameT };
}
// 第二個人站的位置：跟原本守他的人夾成一個角，擋在他往籃框和往中間的那一側，留一步的距離不撞上去
function trapSpot(h, g, q) {
  const gx = g.pos.x - h.pos.x, gz = g.pos.z - h.pos.z, gl = hyp(gx, gz) || 1, B = toRim(h); let sx = -B.z, sz = B.x; if ((q.pos.x - h.pos.x) * sx + (q.pos.z - h.pos.z) * sz < 0) { sx = -sx; sz = -sz; } if ((gx * sx + gz * sz) / gl > 0.45) { sx = -sx; sz = -sz; }
  const x = B.x * 0.45 + sx * 0.9, z = B.z * 0.45 + sz * 0.9, l = hyp(x, z) || 1; return { x: clamp(h.pos.x + h.vel.x * 0.2 + x / l * 0.92, -HX + 0.4, HX - 0.4), z: clamp(h.pos.z + h.vel.z * 0.2 + z / l * 0.92, -HZ + 0.4, HZ - 0.4) };
}


// ================= 玩家拿球時，隊友看他在做什麼來配合 =================
// 電腦拿球時大家照戰術本跑；玩家拿球時戰術本停掉（10f_playbook.js），平常的隊形、擋拆、無球掩護照樣有，另外再加上這裡的：
//   傳切：玩家傳完球，操作權跳到接球的人身上，原本那個人不會站在原地看，防他的人一轉頭就往籃下切；切不進去就換到另一邊的空位。
//   擺脫：被人貼著守、等了一下還是沒空檔，就先往籃下頂兩步再彈出來接球（一次一個人做，其他人站好自己的位置，場上才不會亂）。
//   要球：真的有空檔的人停下來舉手，讓玩家一眼看到該傳給誰（同一時間只有一個人舉）。
// 傳得到的人：從球到他身上的路線沒被擋住、距離不會太遠、自己身上沒黏著人
function outletOf(h, q) {
  const o = S.off && S.off[h.team]; if (q === h || q.team !== h.team || downed(q) || q.action || airborne(q) || q.cutting > 0 || q.vcutT > 0 || o && o.stage !== 'show' && (o.run === q || o.big === q)) return false; const l = hyp(q.pos.x - h.pos.x, q.pos.z - h.pos.z); if (l < 2 || l > 9.4 || q.pos.x * S.attack[q.team] < 0.5) return false;
  if (q.outH === h && S.gameT >= q.outAt && S.gameT - q.outAt < 0.09) return q.outV; q.outAt = S.gameT; q.outH = h; return q.outV = nearestOpp(q)[1] > 0.55 && bestOdds(h, q) < 0.06;
}
// 要去切、去跑掩護之前先看：我（們）離開之後，玩家手上還有沒有至少一個傳得到的人。沒有就先留著當接應
const leaveOutlet = (h, ...go) => !isUser(h) || globalThis.NOVALVE || teams[h.team].some(q => !go.includes(q) && outletOf(h, q));
// 玩家手上一個傳得到的人都沒有：離球最近、手邊沒事的外圍隊友（一個就好）去接應
function valveOf(h) {
  if (!isUser(h) || h.post || globalThis.NOVALVE) return null; const V = S.valve; if (V && V.at === S.gameT) return V.h === h ? V.q : null;
  let q = null, bd = 99; if (!teams[h.team].some(m => outletOf(h, m))) for (const m of teams[h.team]) { if (m === h || downed(m) || m.action || m.oop || m.post || S.screen[h.team]?.screener === m) continue; const d = hyp(m.pos.x - h.pos.x, m.pos.z - h.pos.z) + (m.role >= 3 && m.three < 0.95 ? 3 : 0) - (V && V.q === m ? 1.5 : 0); if (d < bd) { bd = d; q = m; } }
  const t = q ? V && V.q ? V.t + S.dt : 0 : 0; S.valve = { at: S.gameT, h, q, t }; return t > 0.12 ? q : null;
}
function helpUser(p, dt) {
  const h = ball.holder; if (!h || h === p || h.team !== p.team || !S.fc) return;
  if (p.gg != null) {
    if (S.gameT - p.gg > 1.6) p.gg = null;
    else if (h.holdT > 0.08) { p.gg = null; giveGo(p, h); }
  }
  { const on = isUser(h) && S.phase === 'live' && !p.action && !p.post && speedOf(p) < 3 && outletOf(h, p), g = on && guardOf(p); if (g && !(p.openH > 0.1)) p.openS = (g.pos.x - p.pos.x) * Math.cos(p.facing) - (g.pos.z - p.pos.z) * Math.sin(p.facing); p.openH = clamp((p.openH || 0) + (on ? 3 : -3.6) * dt, 0, 1); }
  // 切到有空檔了：舉手要球，玩家一眼就知道可以傳
  if (isUser(h) && p.cutting > 0 && !p.action && !h.action && S.phase === 'live' && distB(p) < 5.6 && S.gameT - (p.wantAt ?? -9) > 3 && cutWorth(h, p) > 1.1) { p.wantAt = S.gameT; signal(p, 'want'); }
  if (!isUser(h) || S.trans || h.action || p.action || p.cutting > 0 || S.phase !== 'live') return;
  if (p.vcutT <= 0) p.vc = null; getFree(p, h, dt);
  const T = S.want || (S.want = [0, 0]); if (S.gameT < T[p.team] || S.gameT - (p.wantAt ?? -9) < 7) return;
  const d = distB(p), o = nearestOpp(p)[1], shot = isThreeSpot(p.pos.x, p.pos.z, p.team) && p.three >= 0.95 && d < 8.3 && o > 2.3, rim = d < 3.4 && o > 1.5;
  p.opT = shot || rim ? (p.opT || 0) + dt : 0; if (p.opT < 0.25 || speedOf(p) > 3) return;
  p.wantAt = S.gameT; T[p.team] = S.gameT + 2.4; p.opT = 0; signal(p, rim && p.canDunk && distB(h) > 3.4 ? 'lob' : 'want');
}
// 切進去的路上和終點附近已經有自己人：不切，免得三個人擠在籃下
function cutFree(p, side) {
  const e = toWorld(p.team, 1.1, side); for (const q of teams[p.team]) if (q !== p && q !== ball.holder) for (const u of [0.55, 0.8, 1]) if (hyp(lerp(p.pos.x, e.x, u) - q.pos.x - q.vel.x * 0.3, lerp(p.pos.z, e.z, u) - q.pos.z - q.vel.z * 0.3) < 2) return false;
  return true;
}
function giveGo(p, h) {
  const d = distB(p), g = guardOf(p), bx = basketX(p.team); if (d < 3.4 || d > 10.5 || h.post && d < 4.5) return;
  const ux = (bx - p.pos.x) / d, uz = -p.pos.z / d, ex = g ? g.pos.x - p.pos.x : 9, ez = g ? g.pos.z - p.pos.z : 9, front = ex * ux + ez * uz, side = Math.abs(ex * uz - ez * ux);
  const open = !g || downed(g) || front < 0.2 || side > 0.9 || hyp(ex, ez) > 2.4;   // 防他的人不在他和籃框中間、或離得夠遠：起步就能甩開
  if (canCut(p) && leaveOutlet(h, p) && cutFree(p, clamp(h.pos.z * 0.2, -1, 1)) && Math.random() < (open ? 0.85 : 0.4 + 0.25 * userStyle(h).pass) * (d > 8.8 ? 0.6 : 1)) { p.cutting = 1.7; p.cutSide = clamp(h.pos.z * 0.2, -1, 1); return; }   // 往球的那一側切，接球的人一眼就看得到
  p.relocT = 3; p.reloc = [rand(-1.5, 1.0), (h.pos.z > p.pos.z ? -1 : 1) * rand(1.0, 2.2)];
}

// 被貼住的人擺脫：往籃下頂，防守的人跟著退，再急停彈出來。彈出來的點往「防守的人在的那一側」的反方向挪一步
function getFree(p, h, dt) {
  const g = guardOf(p), d = distB(p), sc = S.screen[p.team], o = S.off && S.off[p.team]; if (globalThis.NOFREE || !g || p.vcutT > 0 || p.oop || p.relocT > 2.2 || p.post || d < 4.6 || d > 9.4 || (basketX(p.team) - p.pos.x) * S.attack[p.team] < 2.6 || drivePressure(h) > 0.25 || sc && sc.screener === p || o && (o.run === p || o.big === p)) { p.tgT = 0; return; }
  const gd = hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z); p.tgT = gd < 1.55 && !downed(g) ? (p.tgT || 0) + dt : Math.max(0, (p.tgT || 0) - 2 * dt);
  const F = S.freeAt || (S.freeAt = [0, 0]); if (p.tgT < 0.5 || S.gameT < F[p.team] || S.shotClock < 3 || hyp(h.pos.x - p.pos.x, h.pos.z - p.pos.z) < 3 || teams[p.team].some(q => q !== p && (q.vcutT > 0 || q.cutting > 0)) || !leaveOutlet(h, p)) return;
  const bx = basketX(p.team), ux = (bx - p.pos.x) / d, uz = -p.pos.z / d, deny = ((g.pos.x - p.pos.x) * (h.pos.x - p.pos.x) + (g.pos.z - p.pos.z) * (h.pos.z - p.pos.z)) > 0.35 * gd;
  F[p.team] = S.gameT + 2.2 * (1 - 0.35 * userStyle(h).pass); p.tgT = 0;
  if (deny && canCut(p) && cutFree(p, clamp(p.pos.z * 0.15, -1, 1)) && Math.random() < 0.6) { p.cutting = 1.6; p.cutSide = clamp(p.pos.z * 0.15, -1, 1); return; }   // 整個人擋在傳球路線上：直接從他背後切
  const sd = Math.sign((g.pos.x - p.pos.x) * -uz + (g.pos.z - p.pos.z) * ux) || (p.pos.z > 0 ? 1 : -1), L = 2.1, out = { x: p.pos.x + uz * sd * 1.3, z: p.pos.z - ux * sd * 1.3 };
  out.x = clamp(out.x, -HX + 0.9, HX - 0.9); out.z = clamp(out.z, -HZ + 0.7, HZ - 0.7); if (isThreeSpot(p.pos.x, p.pos.z, p.team) && !isThreeSpot(out.x, out.z, p.team)) { out.x = p.pos.x; out.z = p.pos.z; }
  p.vc = { in: { x: p.pos.x + ux * L, z: p.pos.z + uz * L }, out, pop: 0.85 }; p.vcutT = 1.5;
}

// ================= 籃下的配合 =================
// 防守的人擋不擋在 p 和籃框中間（回傳最近的那個離 p 幾公尺；沒有就 9）
function rimFront(p, wide = 0.75) { const d = distB(p) || 1, ux = (basketX(p.team) - p.pos.x) / d, uz = -p.pos.z / d; let f = 9; for (const o of opp(p)) { if (downed(o)) continue; const ex = o.pos.x + o.vel.x * 0.15 - p.pos.x, ez = o.pos.z + o.vel.z * 0.15 - p.pos.z, a = ex * ux + ez * uz; if (a > -0.1 && a < d + 0.4 && Math.abs(ex * uz - ez * ux) < wide) f = Math.min(f, Math.max(0.1, a)); } return f; }
// 玩家的球要傳給籃下附近的人：邊接邊往籃框去，接到就能上，不要往外迎。正前方有人擋著就往空的那一側繞
function catchIn(p, h) {
  const d = distB(p); if (d > 5.2 || d < 1.1) return null; const bx = basketX(p.team), ux = (bx - p.pos.x) / d, uz = -p.pos.z / d, f = rimFront(p); let x = bx - ux * 0.95, z = -uz * 0.95;
  if (f < 1.5) { const g = nearestOpp(p)[0], sd = g && (g.pos.x - p.pos.x) * -uz + (g.pos.z - p.pos.z) * ux > 0 ? -1 : 1; if (d > 3.4) return null; x = p.pos.x + ux * 0.7 - uz * sd * 1.1; z = p.pos.z + uz * 0.7 + ux * sd * 1.1; }
  return { x, z, spd: 1, sprint: d > 2.2, run: true, face: h };
}
// 玩家往裡切、防守的人過來補的時候，籃下的隊友該移到哪：補防的人看不到、玩家又傳得到、接到一步就能上的那一點；不擋玩家的路，也不站在禁區裡等三秒
const RIMSPOTS = [[0.2, 2.75], [1.3, 2.8], [2.5, 3.0], [0.3, 3.8]];
function rimSpot(p, h) {
  if (globalThis.NORIM || !isUser(h) || h === p || !S.fc || S.trans || h.post || p.oop || p.cutting > 0 || p.screening || p.action || h.action && h.action !== 'move') return null;
  const dh = distB(h), drv = drivePressure(h), d = distB(p); if (drv < 0.3 || dh > 8.2 || d > 5.4 || S.screen[p.team] && S.screen[p.team].screener === p) { p.rsp = null; return null; }
  const R = p.rsp; if (R && S.gameT >= R.at && S.gameT - R.at < 0.16) return R; const bx = basketX(p.team), s = S.attack[p.team], hx = h.pos.x + h.vel.x * 0.3, hz = h.pos.z + h.vel.z * 0.3, lx = bx - hx, lz = -hz, ll = hyp(lx, lz) || 1; let best = null, bv = -9;
  for (const [u, v] of RIMSPOTS) for (const sd of [-1, 1]) {
    const x = bx - s * u, z = v * sd; if (Math.abs(x) > HX - 0.5) continue; const k = clamp(((x - hx) * lx + (z - hz) * lz) / (ll * ll), 0, 1), lane = hyp(x - hx - k * lx, z - hz - k * lz); let first = 1.2;
    for (const q of opp(p)) { if (downed(q) || q === guardOf(h) && dh > 3) continue; first = Math.min(first, eta(q, bx - s * 0.9, z * 0.45, 0.6)); }
    let mate = 0; for (const q of teams[p.team]) if (q !== p && q !== h) mate = Math.max(mate, 2 - hyp(q.pos.x - x, q.pos.z - z));
    const val = 1.1 * first - 3 * spotOdds(h, x, z, null, p.scale) - 1.6 * Math.max(0, 1.8 - lane) - 0.3 * hyp(x - p.pos.x, z - p.pos.z) - 1.2 * mate + (R && R.u === u && R.sd === sd ? 0.35 : 0); if (val > bv) { bv = val; best = { x, z, u, sd }; }
  }
  return p.rsp = best ? { ...best, run: true, at: S.gameT } : null;
}

// 切入。先騙再切：往球的方向上來兩步，防守的人一跟上來就轉身往籃下；切的時候從防守的人外側繞過去，不是一頭撞上他
function startCut(p, h, fake) {
  const d = distB(p) || 1, bx = basketX(p.team), g = guardOf(p), ux = (bx - p.pos.x) / d, uz = -p.pos.z / d, lat = g ? (g.pos.x - p.pos.x) * -uz + (g.pos.z - p.pos.z) * ux : 0, bl = hyp(h.pos.x - p.pos.x, h.pos.z - p.pos.z) || 1;
  p.cutWay = Math.abs(lat) > 0.12 ? -Math.sign(lat) : Math.sign((h.pos.x - p.pos.x) * -uz + (h.pos.z - p.pos.z) * ux) || 1;   // 從哪一側過去：防守的人偏哪邊就走另一邊；他站正中間就走靠球那邊
  p.cutSide = clamp(p.cutWay * -uz * 1.1 + p.pos.z * 0.12, -1.2, 1.2);
  if (fake) { p.fkT = 0.5; p.fk = { x: clamp(p.pos.x + (h.pos.x - p.pos.x) / bl * 1.7 - ux * 0.5, -HX + 0.8, HX - 0.8), z: clamp(p.pos.z + (h.pos.z - p.pos.z) / bl * 1.7 - uz * 0.5, -HZ + 0.7, HZ - 0.7) }; } else { p.fkT = 0; p.cutting = 1.7; p.cutFor = 0; }
}
// 還在往籃框衝、前面也沒有人擋住：切到底，不要因為時間到了就在半路停下來（原本只給 1.7 秒，從三分線外常常還差三公尺就停了，所以怎麼切都沒有機會）
function cutAlive(p) { const d = distB(p); if (d < 1.4) return false; const v = ((basketX(p.team) - p.pos.x) * p.vel.x - p.pos.z * p.vel.z) / d; return v > 1.6 && rimFront(p) > 0.7; }
// 現在把球傳給正在切的人，值幾分：球到的時候他在哪、到籃下要多久，跟每個防守的人趕到籃框前比。lead 秒之後才出手也算
function cutWorth(h, q) {
  const d = distB(q), bx = basketX(q.team); if (d > 7 || d < 0.6) return 0; const v = ((bx - q.pos.x) * q.vel.x - q.pos.z * q.vel.z) / d; if (v < 1.8) return 0;
  const L = hyp(q.pos.x - h.pos.x, q.pos.z - h.pos.z), tc = 0.3 + L / 12.5, sp = Math.min(5.2, speedOf(q) + 0.8), rest = Math.max(0, d - sp * tc - 1.7), fin = tc + Math.max(0.12, rest / 4.8) + 0.42, ux = (q.pos.x - bx) / d, uz = q.pos.z / d; let first = 9; for (const o of opp(q)) { if (downed(o)) continue; first = Math.min(first, eta(o, bx + ux * 0.8, uz * 0.8, 0.55)); }
  const t = Math.max(0.02, tc), ghost = { x: q.pos.x + q.vel.x * t * 0.9, z: q.pos.z + q.vel.z * t * 0.9 }, o = spotOdds(h, ghost.x, ghost.z, null, q.scale); return 2 * (0.42 + 0.48 * smooth(-0.45, 0.25, first - fin)) * (1 - o) - 0.6 * o;
}
// 切到一半，防守的人還在前面：先繞過他的肩膀
function cutAround(p, w) {
  const g = guardOf(p); if (!g || p.cutWay == null || downed(g)) return w; const dx = w.x - p.pos.x, dz = w.z - p.pos.z, l = hyp(dx, dz) || 1, ux = dx / l, uz = dz / l, ex = g.pos.x + g.vel.x * 0.12 - p.pos.x, ez = g.pos.z + g.vel.z * 0.12 - p.pos.z, a = ex * ux + ez * uz, lat = ex * -uz + ez * ux;
  if (a < -0.1 || a > 2.2 || a > l || Math.abs(lat) > 0.85) return w; const k = p.cutWay * 0.95; return { ...w, x: p.pos.x + ex + -uz * k, z: p.pos.z + ez + ux * k };
}


// ================= 傳球會不會被抄 =================
// 球照真的路線飛。每一次傳球，守方五個人各自算：球飛過來的路上，有沒有一點是我（反應過來、移過去、伸手或跳起來）碰得到的。
// 最有把握的那個去攔，攔不攔得到看差多遠、他多會守、傳的人多會傳；手真的碰到球才算。
// 傳球的人出手前（換一種傳法繞過去）、隊友站位、電腦選擇傳給誰，用的都是同一套算法，所以「看起來傳得到」跟「真的傳得到」是同一回事。
const CUT_DT = 0.04, _cutP = [0, 0, 0];
// 守的人 q：球出手 t 秒後飛到 (x, y, z)，他碰得到的把握 0～1。rt＝幾秒才反應過來
function cutReach(q, x, y, z, t, rt, lead) {
  const m = Math.min(t + lead, 0.4), gx = q.pos.x + q.vel.x * m, gz = q.pos.z + q.vel.z * m, mv = Math.max(0, t - rt), d = Math.max(0, hyp(x - gx, z - gz) - Math.min(2.1 * mv * mv, 1.3)), up = y - q.reach + 0.05;
  if (d > 1.1) return 0;
  if (up <= 0) { const dy = y - 1.5 * (q.scale || 1), h = y < 0.95 ? 0.45 : Math.sqrt(Math.max(0.03, 0.56 - dy * dy)); return smooth(h + 0.12, h - 0.55, d) * smooth(0.1, 0.3, t); }
  const lim = (0.42 + 0.1 * q.blk) * (q.jmp || 1); if (up > lim || t < 0.34 || isUser(q)) return 0;
  return -0.8 * smooth(0.65, 0.2, d) * smooth(lim * 1.05, lim * 0.45, up) * smooth(0.34, 0.5, t);   // 負的＝要跳起來
}
// 沿著球路找最危險的那一點。x0…：出手點；v：初速；T：飛多久
function cutScan(x, y, z, vx, vy, vz, T, from, to, lead = 0, skip = null) {
  let best = null, bv = 0.06; const h = CUT_DT; for (let t = h; t < T - 0.05; t += h) {
    vy -= G * h; x += vx * h; y += vy * h; z += vz * h; if (y < BALL_R) { y = BALL_R; vy = Math.abs(vy) * 0.76; vx *= 0.88; vz *= 0.88; } if (t < 0.12) continue;
    for (const q of opp(from)) { /* 最後 0.2 秒接球的人會迎上去、用身體護著 */ if (q === skip || downed(q) || !solid(q) || airborne(q) || q.action === 'fall' || q.slowT > 0.3) continue; const w = (t > T - 0.2 ? 0.4 : 1) * cutReach(q, x, y, z, t, 0.24 * (q.team === 1 ? D().react : 1) - (q.prd && q.prd.ok ? 0.1 : 0) - lead, lead), a = Math.abs(w); if (a > bv) { bv = a; best = { q, t, x, y, z, w: a, jump: w < 0 }; } }
  }
  if (best) best.p = clamp(best.w * 1.0 * best.q.def * (best.q.team === 1 ? D().steal : 1) / Math.pow(from.pass || 1, 0.8) * (globalThis.CUTK ?? 1), 0, 0.85);
  return best;
}
// 球路上有沒有站著人（敵我都算，不管他有沒有要攔）：球會直接打到身體彈掉。回傳 0～1
function bodyScan(x, y, z, vx, vy, vz, T, from, to, lead) {
  if (globalThis.NOBODY || S.phase !== 'live') return 0; let w = 0; const h = 0.03;
  for (let t = h; t < T - 0.07; t += h) {
    vy -= G * h; x += vx * h; y += vy * h; z += vz * h; if (y < BALL_R) { y = BALL_R; vy = Math.abs(vy) * 0.76; vx *= 0.88; vz *= 0.88; }
    for (const q of players) { if (q === from || q === to || !q.onCourt || q.hidden) continue; const k = q.scale || 1, top = (downed(q) ? 0.6 : 1.97 * k) + (q.jy || 0); if (y > top + 0.12) continue; const m = Math.min(lead + t, 0.45), d = hyp(x - q.pos.x - q.vel.x * m, z - q.pos.z - q.vel.z * m), r = (y < 0.95 ? 0.16 : y < 1.6 * k ? 0.23 : 0.15) * k + BALL_R + 0.13 * smooth(0.3, 1.5, hyp(q.vel.x, q.vel.z)); w = Math.max(w, smooth(r + 0.08, r - 0.03, d));   /* 正在動的人預測不準，多留一點 */ }
    if (w > 0.98) break;
  }
  return w;
}
const _cutT = V3();
// 還沒傳：照這種傳法傳給他，會被抄的機會。lead＝起手動作大約要多久
function passOdds(p, to, kind = 'passC', lead = 0.28, skip = null) {
  const dx = to.pos.x - p.pos.x, dz = to.pos.z - p.pos.z, l = hyp(dx, dz) || 1, from = { x: p.pos.x + p.vel.x * lead * 0.6 + dx / l * 0.35, y: (kind === 'hook' || kind === 'skip' || kind === 'passO' || kind === 'high' ? 2.0 : 1.35) * (p.scale || 1), z: p.pos.z + p.vel.z * lead * 0.6 + dz / l * 0.35 };
  // 單手傳是從身體側邊出手的（passHand）：從那一側算起，才看得出來繞不繞得過站在正前方的人
  { const tn = wrap(Math.atan2(dx, dz) - p.facing), one = ONEHAND.has(kind) || (kind === 'passC' || kind === 'passB') && Math.abs(tn) > 1.13; if (one && p.A) { const sg = (Math.abs(tn) > 0.23 ? tn > 0 : p.A.hand === 0) ? 0.36 : -0.36; from.x += Math.cos(p.facing) * sg; from.z -= Math.sin(p.facing) * sg; } }
  const spd = p.passSpd; p.passSpd = 12.5; const T = catchPoint(_cutT, p, to, kind, from); p.passSpd = spd; let vx = (_cutT.x - from.x) / T, vz = (_cutT.z - from.z) / T, vy = (_cutT.y - from.y) / T + 0.5 * G * T;
  if (kind === 'passB' || kind === 'pocket') { const f = bounceFlight(from.y, _cutT.y, BALL_R, G, T); vx = (_cutT.x - from.x) * f.horizontal; vz = (_cutT.z - from.z) * f.horizontal; vy = f.vy; }
  const c = cutScan(from.x, from.y, from.z, vx, vy, vz, T, p, to, lead, skip), hit = to === _ghost ? 0 : 0.85 * bodyScan(from.x, from.y, from.z, vx, vy, vz, T, p, to, lead);
  return hit > (c ? c.p : 0.05) ? { ...(c || { q: null, t: 0, x: from.x, y: from.y, z: from.z, w: hit }), p: hit, body: true } : c;
}
// 換一種傳法繞得過去就換：地板、頭上、勾傳、大弧線
const ONEHAND = new Set(['lead', 'hook', 'wrap', 'pocket', 'lookaway', 'shovel', 'outlet']);
const OTHER = [['lead', 2.4, 8.6], ['passB', 2, 8.2], ['high', 3, 9.5], ['hook', 3.1, 8.5], ['skip', 6, 13], ['passO', 4, 12], ['passC', 1.5, 8.6]];
function saferPass(p, to, kind, lane) {
  // The generic risk estimate starts the flight on the centre line.
  // A single committed defender has already shown which side is
  // open. Preserve the wide bounce under raised arms, or the high
  // arc over low hands. Further traffic still needs a second read.
  // Test the wide bounce on the side it will really take, so only
  // another body beyond that defender sends us looking for a new pass.
  // A planted guard is already measured by the lane reader itself.
  const wide=lane.bounceLane?.q;
  let blocked=false;
  if(lane.guards===1 && !(kind==='passB' && wide && speedOf(wide)<1)){
    const was=p.bounceLane;
    p.bounceLane=kind==='passB' && lane.bounceLane ? {...lane.bounceLane} : null;
    blocked=!!passOdds(p,to,kind)?.body;
    p.bounceLane=was;
  }
  if(lane.guards===1 && !blocked && (kind==='passB' && lane.bounceLane && lane.low<.28 ||
      kind==='high' && lane.low>.55 && lane.high<.24))return kind;
  if (['passH', 'oop', 'behind', 'shovel', 'touch', 'wrap'].includes(kind)) return kind; const o = passOdds(p, to, kind); if (!o || o.p < 0.07 || kind === 'outlet' && !o.body || kind === 'pocket' && o.body) return kind;
  const d = hyp(to.pos.x - p.pos.x, to.pos.z - p.pos.z); let best = kind, bp = o.p - 0.04; for (const [k, a, b] of OTHER) { if (k === kind || d < a || d > b) continue; const e = passOdds(p, to, k), v = e ? e.p : 0; if (v < bp) { bp = v; best = k; } }
  return best;
}
// 傳給他（或站在某一點的人）最安全的傳法，會被抄的機會
function bestOdds(p, to, skip) { const d = hyp(to.pos.x - p.pos.x, to.pos.z - p.pos.z); let b = 1; for (const k of ['passC', 'passB', 'high', 'passO']) { if (k === 'high' && d < 3 || k === 'passO' && d < 4 || k === 'passB' && d > 8.2) continue; const o = passOdds(p, to, k, 0.28, skip), v = o ? o.p : 0; if (v < b) b = v; if (b === 0) break; } return b; }
// 電腦傳球前估風險用（同一刻同一對人只算一次）
function feedRisk(p, q) { const M = p.frM && p.frT === S.gameT ? p.frM : (p.frT = S.gameT, p.frM = new Map()); let v = M.get(q); if (v == null) M.set(q, v = bestOdds(p, q)); return v; }
const _ghost = { pos: { x: 0, z: 0 }, vel: { x: 0, z: 0 }, facing: 0, scale: 1 };
// 隊友如果站在 (x, z)：防他的人會跟著過來，不算；看其他人擋不擋得到
function spotOdds(h, x, z, own, k) { _ghost.pos.x = x; _ghost.pos.z = z; _ghost.facing = Math.atan2(h.pos.x - x, h.pos.z - z); _ghost.scale = k || 1; return bestOdds(h, _ghost, own); }
// 傳球的人一起手，路線旁最有機會的那個人看不看得出來（守得好、對手難度高的看得出來的次數多）
function spotPass(p, to, kind) { const c = passOdds(p, to, kind); if (!c || !c.q || isUser(c.q) || Math.random() > clamp(0.62 * c.q.def / (c.q.team === 1 ? D().react : 1), 0.25, 0.92)) return null; return c; }
// 球離手那一刻：決定誰去攔、攔不攔得到
function planCut(ps) {
  if (S.phase !== 'live' || ps.lob || ps.hand) return; const v = ball.vel, c = cutScan(ball.pos.x, ball.pos.y, ball.pos.z, v.x, v.y, v.z, ps.T, ps.from, ps.to); if (!c) return;
  const ok = Math.random() < c.p; if (!ok && Math.random() > 0.35 + 0.5 * c.w) return; ps.cut = { ...c, ok, clean: Math.random() < (c.jump ? 0.15 : 0.55) };
}
function tipPass(q, ps, clean) {
  const h=ps.from;
  sfx.oh();
  if(clean){
    S.stats[q.team].stl++;q.st.stl++;
    S.stats[h.team].tov++;h.st.tov++;
    pbpSteal(q,true);
    // giveBall reads the live reach to carry the interception grip
    // through the first gather. Retire it after the transition.
    giveBall(q,'steal');
    q.lane=null;
    return;
  }
  q.lane=null;
  // A tip is a live ball. Settle the steal and turnover only when
  // the defense controls it, including a teammate chasing it down.
  ps.deflected=true;
  ball.poke={handler:h,defender:q,pass:true};
  const v = ball.vel, l = hyp(v.x, v.z) || 1, sd = Math.random() < 0.5 ? 1 : -1, k = rand(0.8, 1.8); sfx.poke(ball.pos, camera); ball.state = 'loose'; ball.lastTeam = q.team;
  ball.vel.set(-v.x / l * rand(0.2, 1.4) - v.z / l * sd * k, rand(0.4, 1.4), -v.z / l * rand(0.2, 1.4) + v.x / l * sd * k); ps.to.noGrabT = Math.max(ps.to.noGrabT, 0.3); q.noGrabT = 0.12;
}
// 球一格會飛二十公分，只看每一格的位置會從手中間跳過去：看手掌離「這一格球走過的那一段」多近
function palmSweep(q, dt) {
  let best = 9, bu = 0; const vx = ball.vel.x * dt, vy = ball.vel.y * dt, vz = ball.vel.z * dt, l2 = vx * vx + vy * vy + vz * vz || 1e-6; q.A.palm(0, _th[0]); q.A.palm(1, _th[1]);
  for (const h of _th) { const ax = h[0] - ball.pos.x, ay = h[1] - ball.pos.y, az = h[2] - ball.pos.z, u = clamp((ax * vx + ay * vy + az * vz) / l2, -1, 0), d = Math.hypot(ax - vx * u, ay - vy * u, az - vz * u); if (d < best) { best = d; bu = u; } }
  return [best - BALL_R, bu];
}
// 每一格：去攔的人伸手或起跳，手真的碰到球才算。回傳 true＝球已經不是這次傳球了
function runCut(ps, dt) {
  const C = ps.cut; if (!C) return false; const q = C.q, left = C.t - ps.t; if (left < -0.16 || downed(q)) { ps.cut = null; return false; }
  if (left > 0.02 && !(C.jump && C.j)) { const B = ballAt(left, _cutT); C.x = B.x; C.y = B.y; C.z = B.z; }   // 接球的人會移動，球路跟著微調：攔的人也跟著修正
  if (!C.jump) { if (!C.j && left < 0.42 && !q.action) { C.j = 1; q.lane = { ps, tc: left, ok: C.ok, early: 1 };
    if(C.ok)(ps.readers??=[]).push(q); } /* 手臂抬起來要時間：早一點就開始伸 */ }
  else if (!C.j) {
    const n = q.num % 3, clip = ['gb4', 'gb5', 'gb3'][n], from = [6, 4, 5][n], need = (db.by[clip].i.apex - from) / 30 / 1.14; if (left > need + 0.02) return false; C.j = 1; if (!canAct(q) || airborne(q) || hyp(C.x - q.pos.x, C.z - q.pos.z) > 0.85) { ps.cut = null; return false; }
    const dx = C.x - q.pos.x, dz = C.z - q.pos.z, d = hyp(dx, dz) || 1, yaw = dirTo(q, ball.pos.x, ball.pos.z), go = clamp(d - 0.3, 0, 0.35), lh = dx * Math.cos(yaw) - dz * Math.sin(yaw) > 0;
    act(q, 'block', clip, { from, mir: lh, key: 'apex', gain: 1.5, hs: q.A.an.hopFor(clip, 'apex', clamp(C.y - q.reach + (C.ok ? 0.03 : -0.16), 0.12, (0.5 + 0.12 * q.blk) * q.jmp), 1.14), rate: 1.14, tgt: { x: q.pos.x + dx / d * go, z: q.pos.z + dz / d * go, yaw }, on: k => { if (k === 'land') { q.landT = 0.2; q.lobTip = false; } }, end: () => { q.lobTip = false; } });
    q.act.maxWarp = 1.3; q.act.leap = 0.35; q.act.to = Math.min(q.act.to, q.act.ev.land + 9); q.reachBall = lh ? 0 : 1; q.lobTip = C.ok; return false;
  }
  if(!C.j)return false;
  // Keep the lane read, jump and palm sweep. Close a clean catch
  // on the actual pads. An airborne block, or a brush between two
  // samples, can knock it loose without granting possession.
  const lane=q.lane?.ps===ps?q.lane:null;
  if(!C.ok){
    if(lane)laneGrip(q,lane,dt);
    return false;
  }
  const [gap]=palmSweep(q,dt);
  if(gap>.38){C.track=false;return false}
  if(C.clean && !C.jump && lane?.ok && laneGrip(q,lane,dt)){
    ps.cut=null;
    tipPass(q,ps,true);
    return true;
  }
  if(tipLob(C,q.A,ball.pos)){
    ps.cut=null;
    tipPass(q,ps,false);
    return true;
  }
  return false;
}

// ================= 快出界的球：撥回來、救回來，不准站到界外去接 =================
// 球在界外落地才算出界。只要球還在空中、伸手的人腳還踩在界內（或從界內跳起來），把它撥回場內就還能打。
// 1 追球的人只跑到線邊為止，到線之前會先煞車（lineBrake）
// 2 已經踩在界外的人不准碰球（offCourt）：以前會站在界外把球接住，直接變成對方的球
// 3 來不及站穩接、可是手搆得到：單手把球撥向場內的隊友（swat）
const _sv = V3(), overLine = (x, z, m = 0) => Math.abs(x) > HX + m || Math.abs(z) > HZ + m;
const offCourt = p => S.phase === 'live' && !airborne(p) && overLine(p.pos.x, p.pos.z, -0.06);
// 沒人的球什麼時候過線（cross）、什麼時候在界外落地（land）；不會出去就是 null
function outTime(max = 1.1) {
  if (!(ball.state === 'loose' || ball.state === 'shot' && ball.missed)) return null; let cross = -1;
  for (let t = 0; t <= max; t += 0.0334) { const B = ballAt(t, _sv); if (cross < 0) { if (overLine(B.x, B.z, 0.02)) cross = t; } if (cross >= 0 && B.y <= BALL_R + 0.03 && overLine(B.x, B.z)) return { cross, land: t }; }
  return cross < 0 ? null : { cross, land: max };
}
// 傳球飛過頭了（接的人沒接到、球正在離他遠去）：馬上算沒人的球，大家才會去追。以前要再等 0.45 秒，球早就出界了
function flownBy(ps) {
  const t = ps.to; if (S.phase !== 'live' || ps.lob || t.oop || ps.t < ps.T + 0.04) return false; const dx = ball.pos.x - t.pos.x, dz = ball.pos.z - t.pos.z, d = hyp(dx, dz);
  return d > 0.55 && dx * (ball.vel.x - t.vel.x) + dz * (ball.vel.z - t.vel.z) > 2 * d;
}
// 往線外跑的速度上限：照人煞得住的距離算（玩家自己操作的人不管，要踩出去是他的選擇）
// 平常跑動提早收；自己隊的球要出去了就用衝的，衝到線邊才收，不然還沒到就先慢下來，眼睜睜看球出去
function lineBrake(p, g) {
  if (S.phase !== 'live' || isUser(p) || airborne(p) || p.action === 'dive' || p.savT > S.gameT) return; const h = p === ball.holder, k = h ? 0.62 : 0.4, lag = h ? 0.3 : 0.2;   // 運球的人煞得比較慢，早一點收
  for (const [a, v, L] of [['x', 'vx', HX], ['z', 'vz', HZ]]) {
    const s = Math.sign(p.pos[a]) || 1, o = p.vel[a] * s, d = L - k - Math.abs(p.pos[a]) - Math.max(0, o) * lag, m = d > 0 ? Math.sqrt((h ? 6.4 : 9) * d) : -1.6; if (g[v] * s > m) g[v] = m * s;
    if (h && o > m + 0.6 && o > 1) { const b = -clamp((o - m) * 1.5, 0.8, 3.4); if (g[v] * s > b) { g[v] = b * s; g.tx = g.tz = null; g.hl = Math.min(g.hl, 0.1); } }   // 動作還在往外衝：往回用力才停得住
  }
}
// 追沒人的球：來不及走過去就一路用衝的，不要快到了先放慢（以前離球兩公尺半以內會變成防守小碎步，看起來就是擋在那裡不去拿）
function chaseRun(p, tgt, d, v) {
  const g = p.A.an.goal, O = ball.lastTeam === p.team ? outTime(1.4) : null; if (O) p.savT = S.gameT + 0.1; if (d < 0.05) return;
  const need = d / Math.max(0.1, tgt.chase - 0.05); if (need < 0.45 * v) return; const s = need > 0.75 * v ? v : Math.min(v, Math.max(1.2, need * 1.3)), dx = tgt.x - p.pos.x, dz = tgt.z - p.pos.z;
  g.tx = g.tz = null; g.edgeX = g.edgeZ = null; g.vx = dx / d * s; g.vz = dz / d * s; g.hl = 0.11; avoid(p, g); lineBrake(p, g);
}
// 照現在往線外的速度，接住球一定會踩出去：那就不要抱住，用撥的
function carryOut(p) {
  if (globalThis.NCO || S.phase !== 'live' || airborne(p) || p.action === 'dive') return false; let bad = false;
  for (const [a, L] of [['x', HX], ['z', HZ]]) { const s = Math.sign(p.pos[a]) || 1, v = p.vel[a] * s; if (v > 1.5 && L - Math.abs(p.pos[a]) < 0.3 + v * 0.06 + v * v / 19) bad = true; }
  return bad && !!outTime(1);   // 對手最後碰到的也一樣：抱住踩出去反而變成對方的球，不如讓它出界
}
// 單手撥回來：找一個手搆得到、那一刻腳還在界內的時間點
function planSwat(p, at = 0.24) {
  const O = outTime(0.75); if (!O) return null; let best = null; const G0 = p.A.an.goal, ax = G0.vx - p.vel.x, az = G0.vz - p.vel.z, dv = hyp(ax, az) || 1;   // 起步、煞車都要時間，照現在的速度慢慢變到想要的速度來估
  for (let t = at < 0.24 ? 0.04 : 0.1; t <= Math.min(0.48, O.land - 0.02); t += 0.0334) {
    const B = ballAt(t, _sv), k2 = Math.min(1, 7 * t / dv) * t * 0.5, x = p.pos.x + p.vel.x * t + ax * k2, z = p.pos.z + p.vel.z * t + az * k2; if (overLine(x, z, -0.1) || B.y < 0.62 || B.y > p.reach + 0.02) continue;
    const K = p.A.k, c = Math.cos(p.facing) * 0.19 * K, n = Math.sin(p.facing) * 0.19 * K, dy = B.y - 1.46 * K, d = hyp(B.x - x, B.z - z), R = Math.min(hyp(B.x - x - c, dy, B.z - z + n), hyp(B.x - x + c, dy, B.z - z - n));   // 離近的那邊肩膀多遠
    if (R > 0.69 * K || d < 0.4 || Math.abs(wrap(Math.atan2(B.x - x, B.z - z) - p.facing)) > 1.25) continue;   // 直接飛向身體的用雙手接；跑到側後面的不反手去撈
    const sc = Math.abs(R - 0.5) + Math.abs(t - at) * 1.2; if (!best || sc < best.sc) best = { sc, t, x: B.x, y: B.y, z: B.z };
  }
  return best;
}
// 撥給誰：場內、不會太近、身邊人少的隊友；沒有就往場中央撥
function swatTo(p) {
  let to = null, bs = 1e9; for (const t of teams[p.team]) { if (t === p || downed(t) || overLine(t.pos.x, t.pos.z, -0.5)) continue; const d = hyp(t.pos.x - p.pos.x, t.pos.z - p.pos.z), o = nearestOpp(t)[1], L = d || 1, ux = (t.pos.x - p.pos.x) / L, uz = (t.pos.z - p.pos.z) / L; let cut = 9; for (const q of opp(p)) { const qx = q.pos.x - p.pos.x, qz = q.pos.z - p.pos.z, k = clamp(qx * ux + qz * uz, 0.4, L); cut = Math.min(cut, hyp(qx - ux * k, qz - uz * k)); } const sc = Math.abs(d - 3.6) * 0.35 - Math.min(o, 3) * 0.6 + Math.max(0, 0.9 - cut) * 2.2; if (d > 1.3 && d < 8.5 && sc < bs) { bs = sc; to = t; } }
  return to;
}
function startSwat(p) {
  if (globalThis.NSW) return false;
  if (!canAct(p) || p.noGrabT > 0.25 || ball.holder || p.swat || airborne(p) || offCourt(p)) return false; const B = planSwat(p); if (!B) return false; p.swat = { t: B.t, age: 0, h: null }; p.sprint = false; return true;
}
// 每一格：手伸到球的路上，手掌真的碰到球才撥得回來
function runSwat(p, dt) {
  const W = p.swat; if (!W) return; W.t -= dt; W.age += dt;
  if (W.done != null) { W.done += dt; if (W.done > 0.24 || downed(p) || p.action || ball.holder === p) p.swat = null; return; }   // 撥出去之後手順著球的方向送完
  if (S.phase !== 'live' || ball.holder || !['loose', 'shot'].includes(ball.state) || downed(p) || p.action || W.t < -0.14) { p.swat = null; return; }
  if (W.t > 0.05) { const B = planSwat(p, W.t); if (B) W.t = B.t; }   // 人邊跑邊修正：什麼時候碰得到球
  const [gap] = palmSweep(p, dt); W.mg = Math.min(W.mg ?? 9, gap); if (gap > 0.05 + Math.min(0.05, 1.8 * dt)) return;
  if (carryOut(p) || hyp(ball.vel.x, ball.vel.z) > 6 || (outTime(0.4)?.cross ?? 9) < 0.3) batBack(p); else p.swat = null;   // 接得住就用接的（tryGrab）
}
// 手掌已經碰到球：撥回場內
function batBack(p) {
  const to = swatTo(p), v = ball.vel, W = p.swat ||= { t: 0, age: 0.1, h: null }; W.done = 0; p.noGrabT = 0.4;
  const tx = to ? to.pos.x + to.vel.x * 0.35 : p.pos.x * 0.55, tz = to ? to.pos.z + to.vel.z * 0.35 : p.pos.z * 0.45, dx = tx - ball.pos.x, dz = tz - ball.pos.z, d = hyp(dx, dz) || 1, sp = clamp(3.4 + d * 0.55, 4, 7), T = d / sp, y1 = to ? 1.25 : 0.4;
  sfx.poke(ball.pos, camera); ball.state = 'loose'; ball.missed = false; ball.shot = null; ball.pass = null; ball.lastTeam = p.team; v.set(dx / d * sp, clamp((y1 - ball.pos.y) / T + 0.5 * G * T, 0.6, 5.2), dz / d * sp); W.dx = dx / d; W.dz = dz / d; S.swats = (S.swats || 0) + 1;
  cast(['save'], { pri: 3, ttl: 0.6, pr: 0.8, cd: 12 });
}
// 彎腰撿球沒撿到：以前會彎著腰再停 0.4 秒，看著球從旁邊滾出去。現在手一撲空就起身繼續追；手有擦到球的話球會被撥慢，下一下就撿得到
function pickupMiss(p) {
  const A = p.act; if (p.action !== 'pickup' || !A || A.gone || S.phase !== 'live' || ball.holder === p || A.ev.grab == null) return; const f = p.A.an.f, e = A.ev.grab;
  if (ball.holder) { A.gone = true; A.to = Math.min(A.to, Math.max(f + 2, Math.min(e, f + 5))); return; }
  if (f > e - 3) A.mg = Math.min(A.mg ?? 9, palmGap(p)); if (f < e + (floorPickup() ? 3.8 : 1.8)) return; A.gone = true; A.to = Math.min(A.to, f + 1.5); p.rbT = 0.06;
  if (A.mg > 0.1 || ball.state !== 'loose' || offCourt(p) || hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) > 1.3) return;
  const v = ball.vel; v.x *= 0.3; v.z *= 0.3; v.y = Math.max(v.y * 0.3, 0.7); for (const [a, L] of [['x', HX], ['z', HZ]]) { const s = Math.sign(ball.pos[a]) || 1; if (L - Math.abs(ball.pos[a]) < 1.6 && v[a] * s > -0.7) v[a] = -0.7 * s; } ball.lastTeam = p.team; sfx.poke(ball.pos, camera); S.fumbles = (S.fumbles || 0) + 1;
}
// 球已經在手上、人煞不住會踩出去：腳還沒踩到線之前馬上丟回給場內的隊友
function groundSave(p) {
  if (ball.holder !== p || S.phase !== 'live' || airborne(p) || p.holdT > 0.85 || p.holdT < 0.04 || p.passTo || p.action && !['pickup', 'rebound', 'save'].includes(p.action)) return; let bad = 0;
  for (const [a, L] of [['x', HX], ['z', HZ]]) { const s = Math.sign(p.pos[a]) || 1, v = p.vel[a] * s, room = L - Math.abs(p.pos[a]); if (v > 1.8 && room < 0.22 + v * v / 22) bad = Math.max(bad, room < 0.3 + v * 0.07 ? 2 : 1); else if (room < 0.43 && v > (p.action === 'pickup' ? -0.8 : 0.2)) bad = 2; }
  if (!bad) return; const to = swatTo(p); if (!to) { if (bad > 1) { releaseBall(p, 'loose'); batBack(p); } return; } if (bad === 1 && !p.action) { p.noGrabT = 0; doPass(p, to, 9.5); if (p.passTo) return; }
  if (bad < 2) return; p.passTo = to; p.passSpd = 8.5; p.passKind = 'passC'; p.wantLob = false; throwPass(p); p.noGrabT = 0.8; S.gsaves = (S.gsaves || 0) + 1; cast(['save'], { pri: 3, ttl: 0.6, pr: 0.7, cd: 12 });
}
// 電腦：自己隊最後碰到球、球要出去了。先看能不能正常接住（人在界內、時間夠），不行就撥
function saveTick(p, dt) {
  runSwat(p, dt); groundSave(p); pickupMiss(p); if ( p.swat || S.phase !== 'live' || ball.holder || ball.lastTeam !== p.team || !canAct(p) || hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) > 3.4) return;
  p.swCD = (p.swCD || 0) - dt; if (p.swCD > 0) return; p.swCD = 0.05; startSwat(p);
}


// ================= 移動與動作更新 =================
const RUN = 4.5, SPRINT = 1.36;
function steer(p, vx, vz, yaw = null, hl) { const g = p.A.an.goal; g.vx = vx; g.vz = vz; g.tx = g.tz = null; g.yaw = yaw; g.hl = hl || 0.2; aroundDown(p, g); avoid(p, g); lineBrake(p, g); }
// 有人跌坐在前面：繞過去，不會從他身上踩過去
function aroundDown(p, g) { if (S.phase !== 'live') return; const sp = hyp(g.vx, g.vz); if (sp < 0.5) return; for (const q of players) { if (q === p || !downed(q)) continue; const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, d = hyp(dx, dz); if (d > 1.9 || d < 0.02 || (g.vx * dx + g.vz * dz) / (sp * d) < 0.2) continue; let tx = -dz / d, tz = dx / d; if (tx * g.vx + tz * g.vz < 0) { tx = -tx; tz = -tz; } const w = clamp((1.9 - d) / 0.9, 0, 1), ux = lerp(g.vx / sp, tx, w), uz = lerp(g.vz / sp, tz, w), l = hyp(ux, uz) || 1; g.vx = ux / l * sp; g.vz = uz / l * sp; g.tx = g.tz = null; } }
function walkTo(p, x, z, spd, face = null, tight = false, keepFace = false) {
  const g = p.A.an.goal, dx = x - p.pos.x, dz = z - p.pos.z, d = hyp(dx, dz); if (p._arr && d > (tight ? 0.34 : 0.7)) p._arr = false; else if (!p._arr && d < (tight ? 0.16 : 0.26)) p._arr = true; g.hl = 0.24;
  if (p._arr || spd < 0.05) { g.vx = g.vz = 0; g.tx = g.tz = null; g.yaw = face; } else { g.vx = dx / d * spd; g.vz = dz / d * spd; g.tx = x; g.tz = z; g.yaw = keepFace || (d < 0.9 && spd < 2.4) ? face : null; aroundDown(p, g); if (p.team >= 0 && p.onCourt || p.kind === 'ref') avoid(p, g); }
  if(p.team>=0 && p.onCourt){
    yieldLane(p,g);
    insideLines(p,g);
    if((S.phase==='live' || S.phase==='inbound') && !p.scripted && !p.action &&
       p!==ball.holder && p!==S.ib?.thrower && !p.oop && !downed(p))runInside(p,g);
    if(p===ball.holder)lineBrake(p,g);   // 電腦運球太靠近線先收住，不要自己運出界
  }
  return d;
}
// Reserve room for a planted shoe and start braking before the last
// stride. Keep the along-line velocity. Clamping the hips after the
// animation would slide both feet and leave the catch outside the court.
function runInside(p,g){
  const x=p.pos.x,z=p.pos.z;
  if(Math.abs(x)<HX-4.35 && Math.abs(z)<HZ-4.35)return;
  const stride=.57*p.scale;
  for(let k=0;k<2;k++){
    const at=k?z:x,sg=at<0?-1:1,limit=(k?HZ:HX)-stride;
    const room=limit-Math.abs(at);
    if(room>3.75)continue;
    const vx=sg*(k?g.vz:g.vx),v=sg*(k?p.vel.z:p.vel.x);
    // Account for the time before the free foot lands. A full sprint
    // can still carry the shoulders through a handoff after a stop cue.
    const left=room-.105*Math.max(0,v);
    const top=left>0 ? Math.min(Math.sqrt(10.8*left),3.65*left) : Math.max(-2,left*4);
    const speed=Math.min(top,vx);
    // A lateral slide in the captured motion can still be moving
    // forward for another step while the runner is turning in. Give
    // that last plant room for the support foot, on each axis.
    const spare=Math.max(0,room+.095*p.scale);
    const strideCap=sg*Math.max(.01,Math.min(Math.sqrt(15*spare),4.8*spare));
    if(k)g.edgeZ=strideCap;
    else g.edgeX=strideCap;
    if(g.tx!=null){
      if(k)g.tz=clamp(g.tz,-limit,limit);
      else g.tx=clamp(g.tx,-limit,limit);
    }
    if(k)g.vz=sg*speed;
    else g.vx=sg*speed;
    if(v>top || vx>top || room<.1)g.hl=Math.min(g.hl,.078);
  }
}
// 進攻時沒球的人不能踩出界：被隊友的切入路線擠開、讓位時，會一路退到線外，球傳過去一接到就是出界。
// 用剎車距離算（腳步慢半拍，先扣掉四分之一秒會衝過去的距離）：照這個速度停下來會不會過線，會就先收住；已經踩出去的馬上走回來。去追沒人的球不受限
function insideLines(p,g) {
  if(S.phase!=='live' || S.poss!==p.team || ball.holder===p || ball.state==='loose' || ball.missed || p.action || isUser(p))return;
  const lim=(x,v,M,now)=>{ const s=x<0?-1:1,o=Math.abs(x)+Math.max(0,now*s)*.24,w=v*s,room=M-o; if(room<-.04)return s*Math.min(w,-clamp(-room*2.6,.7,2.4)); const top=Math.sqrt(Math.max(0,room)*2*3.4); return w>top?s*top:v; };
  const x=lim(p.pos.x,g.vx,HX-.42,p.vel.x),z=lim(p.pos.z,g.vz,HZ-.42,p.vel.z);
  if(x===g.vx && z===g.vz)return;
  g.vx=x;g.vz=z;g.tx=g.tz=null;
}
// 布料慣性：胸腹追隨身體加減速，左右褲口分別追隨膝蓋。用角色座標計算，腰頭不動。
function swayKit(p, dt) {
  const b = p.A.body, u = b.mat.userData.u;
  if (!b.mat.defines.KIT || !(dt > 0)) return;
  const P = b.P, sn = Math.sin(p.facing), cs = Math.cos(p.facing);
  const knee = i => (P[i*3] - P[0])*sn + (P[i*3+2] - P[2])*cs;
  const l = knee(BN.LLeg), r = knee(BN.RLeg);
  const q = p.fabric || (p.fabric = { x: p.vel.x, z: p.vel.z, y: P[1], l, r });
  const vx = q.x - p.vel.x, vz = q.z - p.vel.z, w = 1 - Math.exp(-dt * 15), k = .004;
  const lag = (v, limit) => clamp(v, -limit, limit);
  const a = u.uSway.value, h = u.uHem.value;
  // A body check can rotate the chest without changing running speed.
  // Cloth trails the recoil, then swings back as the player braces. Feed
  // it through the existing garment solver and keep the usual travel caps.
  const hit = p.A.an.hit;
  const dx = vx*k - (hit ? hit.vx*.00038 : 0);
  const dz = vz*k - (hit ? hit.vz*.00038 : 0);
  a.x = lerp(a.x, lag(dx*cs - dz*sn, .012), w);
  a.z = lerp(a.z, lag(dz*cs + dx*sn, .012), w);
  a.y = lerp(a.y, lag((q.y - P[1])*.004/dt, .012), w);
  // The left and right cuffs move in opposite directions on a hip turn.
  const twist = hit ? .0022*hit.spin : 0;
  h.z = lerp(h.z, lag((q.l - l)*.006/dt + twist, .014), w);
  h.w = lerp(h.w, lag((q.r - r)*.006/dt - twist, .014), w);
  q.l = l; q.r = r; q.y = P[1]; q.x = lerp(q.x, p.vel.x, w); q.z = lerp(q.z, p.vel.z, w);
}
// Replay writes historical values into the same uniforms. Restore the
// athlete's own clock together with the wetness when live poses resume.
function syncSweat(A) {
  const r=A.an.reaction, skin=A.body.mat.userData.u;
  skin.uSweat.value=r ? r.feel.wet : 0;
  skin.uSweatTime.value=r ? r.time+r.phase : 0;
  const dry=r?.feel.responses;
  skin.uBrowDry.value.set(dry?.wipeLeft??0,dry?.wipeRight??0);
  if(r)skin.uClothWet.value.fromArray(r.feel.cloth);
  else skin.uClothWet.value.set(0,0,0,0);
}
function stepActor(p, dt) { const A = p.A; if (p.cel) celebHands(p);
  const r=A.an.reaction;
  if(r){
    const opposite=1-p.team;
    const mark=S.phase==='live' && ball.holder?.team===opposite && p.onCourt
      ? teams[opposite][dmapOf(p.team)?.[p.idx]??p.idx] : null;
    r.step(p,dt,S.phase,ball,mark,S.quarter);
    const c=p.cel;
    if(c){
      const take=c.full?A.an.act:A.an.ov;
      if(take && take===c.O && !take.out){
        const clip=take.c?.n??take.name;
        r.feel.responses.wipe(clip,(c.full?A.an.f:take.f)-c.s,c.mir);
      }
    }
    syncSweat(A);
  }
  // Spot the landing as the player unwinds from a one-handed hang.
  A.dunkPose=p.dunk;
  // 空接先由指掌承接球速，再把手臂的控制權交給抓框動作。
  if (p.dunk?.lobAge != null) {
    p.dunk.lobAge += dt;
    const load = p.dunk.two ? .036 + .010 * smooth(.16, .26, A.fixU) : .036;
    p.dunk.lobLoad = smooth(0, load, p.dunk.lobAge);
  }
  // The reach target is discarded at 0.20 s. Let the fingers finish
  // relaxing on the same clock without skipping straight to one second.
  A.unhookAge=p.unhook?.t??(p.dunk?.releasedGrip?Math.min(1,(A.unhookAge??0)+dt):1);
  if(A.scoreAge!=null){
    A.scoreAge+=dt;
    if(A.scoreAge>=3 || A.bl.on)A.scoreAge=null;
  }
  A.landingSight=p.dunk?.grip && !p.dunk.two ? smooth(.12,.36,p.dunk.t) : 0;
  // 先解抓框接觸，再記錄實際的肘腕方向。鬆手的第一步不可沿用未解算的手臂。
  const grip=p.dunk?.grip && (!p.dunk.releasedGrip || !!p.unhook);
  if(ball.state==='loose' && ball.pass?.deflected &&
     (ball.pass.carom===p || ball.poke?.pass && ball.poke.defender===p)){
    // The next loose-ball reach may begin before this defender is
    // eligible for possession. Preserve the last visible arm position.
    const prev=ball.pass.brushPalm??=new Float32Array(6);
    A.palm(0,prev);A.palm(1,prev,3);
  }
  A.update(dt,grip);
  if(S.rb?.ft && rbHolding(p) && A.bl.on)A.seatPass(A.bl,dt,'pump');
  if(S.phase==='ft' && S.ft?.shooter===p && S.ft.b?.to &&
     S.ft.b.T-S.ft.b.t<.10 && A.body.c.build?.parts){
    // The last bounce can meet the fingertips before the holding
    // frame. Let the hands yield without moving the incoming ball.
    A.seatPass(ball.pos,dt,'brush');
  }
  // The collision spring advances inside A.update. Latch the solved
  // impulse before this frame's face uniforms and garment pass.
  if(r){
    r.impact=A.an.hit?.impact??0;
    r.impactSide=A.an.hit?.side??0;
  }
  // update 的動作結束回呼可能在這一格已清掉空接灌籃。仍要更新手臂歷史。
  if (grip && p.dunk?.grip) A.finishAtRim(p.dunk, p.unhook?.t);
  if(A.rim || grip) A.steadyArms(dt,p.dunk,p.unhook?.t);
  // The returning arm spring acts after the release. A safe grip
  // and a safe falling pose can still interpolate through the rail.
  if(grip && p.unhook && p.dunk)A.protectForearms(p.dunk,false,.013,true);
  if (p.dunk?.lobAge != null && A.bl.on && A.fixU < .6) {
    if (p.dunk.lobLoad < 1) A.openLob(p.dunk, p.dunk.spread * (1 - p.dunk.lobLoad));
    // Let the elbow absorb the switch from a moving fingertip to
    // the overhead load. Then solve contact against that actual pose.
    const {palms,two,hand,lobLoad}=p.dunk;
    const reach=dt*(4.7+4.3*lobLoad);
    const swing=reach+dt*1.5*lobLoad;
    const left=A.easePalm(0,palms,two || hand===0 ? reach : swing,0,true);
    const right=A.easePalm(1,palms,two || hand===1 ? reach : swing,3,true);
    if(left || right)A.body.skin();
    p.dunk.padContact = A.catchLob(A.bl, dt, p.dunk, true);
    A.palm(0,palms);A.palm(1,palms,3);
  } else if(p.dunk?.palms && !p.dunk.two){
    // Still swinging for balance as the loaded hand starts to grab
    // the rim. Finish the free arm's arc instead of jumping straight
    // back to the recorded pose when the ball constraint fades.
    const {palms,hand}=p.dunk,h=hand^1;
    if(A.easePalm(h,palms,10.5*dt,h*3,true))A.body.skin();
    A.palm(h,palms,h*3);
  }
  p.pos.set(A.an.root.x, 0, A.an.root.z); p.facing = A.an.root.yaw; if (A.an.act) p.vel.set(A.an.vx, 0, A.an.vz); else p.vel.set(A.an.sim.vx, 0, A.an.sim.vz); p.jy = A.an.airH + (A.an.pin ? Math.max(0, A.an.pin.y - A.k) : 0);
  swayKit(p, dt);
  // 沿用原本的抽樣節奏選替換音色，實際出聲由鞋底接觸決定
  p.sqT = (p.sqT || 0) - dt; const ax = p.vel.x - (p.pvx || 0), az = p.vel.z - (p.pvz || 0); p.pvx = p.vel.x; p.pvz = p.vel.z; p.acc = lerp(p.acc || 0, hyp(ax, az) / Math.max(dt, 1e-3), 0.25);
  if (p.sqT <= 0 && p.acc > 7.5 && p.jy < 0.02 && S.phase === 'live') { p.sqT = rand(0.35, 0.9); if (Math.random() < 0.55) sfx.shoeColour(p); }
}
// 換場景瞬間移位後，先在幕後站個兩三秒，畫面切過來時已經是自然站姿（不會看到剛擺好的怪姿勢）
// 換節、暫停回來直接站好：在一格裡先跑一兩秒的動作。前面只算骨架、只找兩次片段（第二次要等人停穩，不然會停在還在移重心的片段，接著多挪幾公分），最後三步才加上手臂、手指和視線；
// 十個人全部照平常那樣算要 35～55 毫秒，手機會頓一下（test/tick_spikes.py）
function settle(mode) { for (const p of players) { if (!p.A) continue; const x = p.pos.x, z = p.pos.z, yaw = p.facing, an = p.A.an, r = an.root, n = 9 + (Math.random() * 9 | 0); for (let i = 0; i < n; i++) { steer(p, 0, 0, yaw); p.A.setMode(mode); if (i && i !== n - 3) { an.srch = 1; an.want = false; } else an.srch = 0; if (i < n - 3) an.update(0.066); else p.A.update(0.066); } an.srch = Math.random() * 0.1; const dx = x - r.x, dz = z - r.z; r.x = an.sim.x = x; r.z = an.sim.z = z; an.sim.yaw = r.yaw; for (const f of an.feet) { if (f.x != null) { f.x += dx; f.z += dz; } f.lock = false; } p.pos.set(x, 0, z); p.facing = r.yaw; p.vel.set(0, 0, 0); } }
// 依真人籃板片段推算：從哪一格開始跳、站到哪裡，手剛好在最高處碰到球
const RB = [['rb1'], ['rb2'], ['rb3'], ['rb4'], ['rb5'], ['rb6'], ['rb7'], ['rb8'], ['rb9'], ['gr1'], ['gr2']].map(x => x[0]), PK = ['pk1', 'pk2', 'pk3', 'pk4', 'pk5', 'pk6', 'pk7'], _B = V3(), _o = {}, _rd = {};
// 要跳的動作一定從起跳前至少零點一秒（先蹲再跳）開始；不會一開始人就已經在半空中
function planGrab(p, list, maxT, loose = 1) {
  // A resting ball can wait for a real bend at the hips. Starting
  // six frames before contact leaves a standing player reaching a
  // forearm short of the floor. Keep the quick option for a live chase.
  const bend=list===PK && floorPickup() && speedOf(p)<1.3 && hyp(ball.vel.x,ball.vel.z)<1.8;
  const k = p.A.k; let best = null; const yaw0 = dirTo(p, ball.pos.x, ball.pos.z), traj = []; for (let i = 0; i <= Math.ceil(maxT / 0.0334); i++) traj.push(ballAt(i * 0.0334, V3()).clone());
  const used = S.grabs || (S.grabs = []); for (const name of list) { const again = used.lastIndexOf(name) < 0 ? 0 : 0.10 + 0.05 * Math.max(0, used.lastIndexOf(name) - used.length + 4), vary = again + rand(0, 0.08); const c = db.by[name], g = c.i.grab, off = c.i.off, an = p.A.an, jumpC = off != null, rate = 1.12, [l1, lb, hm] = jumpC ? (p['pk_' + name] ||= (() => { const a = an.hopLift(name, 'grab', 1, 1.12), b = an.hopLift(name, 'grab', 2, 1.12) - a; return [a, Math.max(0.06, b), an.hopFor(name, 'apex', 0.60 * p.jmp, 1.12)]; })()) : [0, 0, 1];
    for (const mir of [false, true]) { db.ball(c.s + g, mir, _o); const ox = _o.x * k, oy = _o.y * k, oz = _o.z * k; if (_o.wl + _o.wr < 0.1) continue;
      for (let from = Math.max(1, Math.floor(jumpC ? off - 9 : g - 16)); from <= (jumpC ? Math.min(g - 5, off - 3) : g - 5); from += 2) { let t = (g - from) / 30 / rate, hs = 1, B = null; for (let q = 0; q < 3; q++) { B = traj[Math.min(traj.length - 1, Math.round(t / 0.0334))]; if (!jumpC) break; hs = clamp(1 + (B.y - oy - l1) / lb, 0.35, hm); t = (Math.max(0, off - from) + (g - Math.max(off, from)) * Math.sqrt(hs)) / 30 / rate; } if (t > maxT) continue; const y = oy + (jumpC ? l1 + lb * (hs - 1) : 0), dy = B.y - y; if (Math.abs(dy) > 0.24 * loose) continue;
        const yaw = Math.atan2(B.x - p.pos.x, B.z - p.pos.z), near = hyp(B.x - p.pos.x, B.z - p.pos.z) < 0.35, dy0 = wrap(yaw - p.facing), yw = near ? p.facing : p.facing + clamp(dy0, -6.5 * t, 6.5 * t), cs = Math.cos(yw), sn = Math.sin(yw), tx = B.x - (cs * ox + sn * oz), tz = B.z - (-sn * ox + cs * oz), D = db.rootDelta(Math.round(c.s + from), Math.round(c.s + g), mir, _rd), y1 = yw - (D.yaw || 0), c1 = Math.cos(y1), s1 = Math.sin(y1), dd = hyp(tx - p.pos.x - p.vel.x * t * 0.35 - (c1 * D.x + s1 * D.z) * k, tz - p.pos.z - p.vel.z * t * 0.35 - (-s1 * D.x + c1 * D.z) * k); if (dd > (jumpC ? 0.24 + 0.85 * t : 0.2 + 0.6 * t) * Math.min(loose, 1.3) || S.phase === 'live' && overLine(tx, tz, jumpC ? 0.55 : -0.34)) continue;   // dd：照這個動作自己的步伐做完，還差多遠。差太多就是搆不到，不能硬拉過去
        const sc = dd + Math.abs(dy) * 2 + Math.abs(hs - 1) * 0.3 + t * 0.15 + (bend ? Math.max(0,.37-t)*3 : 0) + (near ? 0 : Math.max(0, Math.abs(dy0) - 6.5 * t) * 0.35) + vary; if (!best || sc < best.sc) best = { sc, name, mir, from, t, tx, tz, yaw: yw, hs, rate }; } } }
  return best;
}
function startGrab(p, P, kind) { (S.grabs || (S.grabs = [])).push(P.name); if (S.grabs.length > 5) S.grabs.shift(); const A = act(p, kind, P.name, { mir: P.mir, from: P.from, key: 'grab', tgt: { x: P.tx, z: P.tz, yaw: P.yaw }, gain: 1.7, rate: P.rate, hs: P.hs, keepBall: true, on: k => { if (k === 'land') p.landT = 0.15; } }); A.maxWarp = kind === 'pickup' ? 1.5 : 2; A.leap = 0.7; A.steer = 5; db.ball(A.c.s + A.c.i.grab, P.mir, _o); A.gw = [_o.wl, _o.wr]; A.to = Math.min(A.to, A.ev.grab + (kind === 'rebound' || kind === 'save' ? 17 : 14)); return A; }
// 隊友已經先跳起來要拿了就不跟著跳，留在下面卡位看球；對手早了很多也一樣
function beaten(p, t) { for (const q of players) { if (q === p || q.action !== 'rebound' || !q.act || q.A.an.f > q.act.ev.grab + 1) continue; const e = (q.act.ev.grab - q.A.an.f) / 33.6; if (t > e + (q.team === p.team ? -0.05 : 0.17) && Math.random() < (q.team === p.team ? 0.9 : 0.72)) return true; } return false; }
function tryRebound(p, force) {
  // Meet a short opening tap on the feet. Leaping for a rebound
  // played its grab clip through the ball already in the hands.
  if(!force && S.poss<0 && S.tip?.res && ball.state==='loose' && ball.freeT<S.tip.until)return false;
  if (!canAct(p) || p.noGrabT > 0) return false; const P = planGrab(p, RB, 0.72, force ? 1.7 : p.team === ball.lastTeam ? 0.85 : 1.12); if (P && (force || P.t < 0.62)) { if (!force && beaten(p, P.t)) { p.rbT = 0.3; return false; } startGrab(p, P, 'rebound'); return true; }
  if (force) { const A = act(p, 'rebound', 'gr1', { from: 8, key: 'apex', gain: 1.4, hs: p.A.an.hopFor('gr1', 'apex', 0.48 * p.jmp, 1.1), rate: 1.1, tgt: { yaw: dirTo(p, ball.pos.x, ball.pos.z) }, on: k => { if (k === 'land') p.landT = 0.18; } }); A.ev.grab = A.ev.apex; p.reachBall = 2; return true; } return false;
}
// 撲球：地板上的球離得有點遠、對手也在搶，整個人往前撲出去用雙手把球蓋住（Meshy 動作）。拿到球的人趴在地上不能抱著球站起來（走步），要馬上傳給隊友，自己再爬起來
const DV = ['dv1'];
function tryDive(p, force) {
  if (!canAct(p) || p.noGrabT > 0.4 || ball.holder || ball.state !== 'loose' || ball.pos.y > 0.6 || S.gameT - (p.diveT || -9) < 3.5 || airborne(p)) return false;
  const P = planGrab(p, DV, 0.6, 1.9); if (!P || P.t < p.noGrabT + 0.03 || (!force && hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) < 1.3)) return false;   // 剛被拍掉球的人也可以撲（撲到的時候已經過了不能碰球的那一下）
  // 撲出去會滑一段：落點不能在界外太遠（不然拿到也是出界）
  if (Math.abs(P.tx) > HX + 0.2 || Math.abs(P.tz) > HZ + 0.2) return false;
  const A = act(p, 'dive', P.name, { mir: P.mir, from: P.from, key: 'grab', tgt: { x: P.tx, z: P.tz, yaw: P.yaw }, gain: 1.7, rate: P.rate, keepBall: true }); A.maxWarp = 4.5; A.steer = 8; db.ball(A.c.s + A.c.i.grab, P.mir, _o); A.gw = [_o.wl, _o.wr]; p.diveT = S.gameT; p.dvT = 0; p.sprint = false; cast(['dive'], { pri: 3, ttl: 0.5, pr: 0.7, cd: 10 }); return true;
}
function updateDive(p, dt) {
  if (p.action !== 'dive' || !p.act) return; const A = p.act, an = p.A.an;
  if (an.f > A.ev.grab + 2 && an.f < A.ev.up) A.r = 1.3;   // 趴在地上那段播快一點，爬起來不拖
  if (ball.holder !== p) { p.dvT = 0; return; } p.dvT += dt; const user = isUser(p);
  if (user ? (inp.b2Down && p.dvT > 0.15) || p.dvT > 1.0 : p.dvT > 0.5) {
    let to = null; if (user && inp.mag > 0.3) to = passTarget(p, { x: inp.x, z: inp.z }); else { let bs = 1e9; for (const t of teams[p.team]) { if (t === p || downed(t)) continue; const d = hyp(t.pos.x - p.pos.x, t.pos.z - p.pos.z), o = nearestOpp(t)[1], s = d * 0.25 - Math.min(o, 3) * 0.6; if (d > 1.2 && s < bs) { bs = s; to = t; } } }
    if (to) { p.passTo = to; p.passSpd = 8.5; p.passKind = 'passC'; throwPass(p); p.noGrabT = 1.2; p.dvT = 0; }
  }
}
// 救球：球快出界了（出界會變對方的球），從界內跳起來在空中把球撈住；人還沒落地就把球丟回場內給隊友
const SV = RB.concat(['sv1']);
function trySave(p) {
  if (!canAct(p) || p.noGrabT > 0.3 || ball.holder || airborne(p) || S.gameT - (p.saveT || -9) < 2.5 || Math.abs(p.pos.x) > HX - 0.05 || Math.abs(p.pos.z) > HZ - 0.05) return false;
  let tx = -1; for (let i = 1; i <= 24; i++) { const B = ballAt(i * 0.0334, _B); if (Math.abs(B.x) > HX + BALL_R || Math.abs(B.z) > HZ + BALL_R) { tx = i * 0.0334; break; } } if (tx < 0.1 || tx > 0.78) return false;
  const P = planGrab(p, SV, tx + 0.24, 1.5); if (!P || P.t < p.noGrabT + 0.03) return false;
  // 撈到球的那一刻，球要還在空中、也不能已經飛出界外太遠
  const B = ballAt(P.t, _B); if (B.y < 0.5 || Math.abs(B.x) > HX + 1.4 || Math.abs(B.z) > HZ + 1.4) return false;
  startGrab(p, P, 'save'); p.saveT = S.gameT; return true;
}
// 人在空中拿到球、落地會踩出界：落地前丟給場內的隊友
function airSave(p) {
  if (ball.holder !== p || !airborne(p) || (p.action !== 'rebound' && p.action !== 'save') || p.holdT < 0.05 || !p.act) return;
  const an = p.A.an, left = an.airLeft(p.act, an.f), lx = p.pos.x + p.vel.x * left, lz = p.pos.z + p.vel.z * left; if (Math.abs(lx) < HX - 0.32 && Math.abs(lz) < HZ - 0.32) return;
  let to = null, bs = 1e9; for (const t of teams[p.team]) { if (t === p || downed(t) || Math.abs(t.pos.x) > HX - 0.3 || Math.abs(t.pos.z) > HZ - 0.3) continue; const d = hyp(t.pos.x - p.pos.x, t.pos.z - p.pos.z), o = nearestOpp(t)[1], sc = Math.abs(d - 4) * 0.3 - Math.min(o, 3) * 0.7; if (d > 1.5 && sc < bs) { bs = sc; to = t; } }
  if (!to) { releaseBall(p, 'loose'); batBack(p); return; } p.passTo = to; p.passSpd = 9.5; p.passKind = 'passC'; p.wantLob = false; throwPass(p); p.noGrabT = 1.0; cast(['save'], { pri: 3, ttl: 0.6, pr: 0.7, cd: 12 });
}
function startPickup(p, still) { if (!canAct(p)) return false; const P = planGrab(p, PK, 0.62, still ? 2.2 : 1.5); if (P) { startGrab(p, P, 'pickup'); return true; } return false; }
// 籃下封阻：算好出手的地方和還剩多少時間。跳了碰得到球才跳；還差一兩步就繼續跑過去；來不及就只把手舉高，不在遠處亂跳
function rimJump(p, sh) {
  const A = sh.act, e = A && A.ev; if (!e || e.rel == null || ball.holder !== sh || !sh.A.an) return false;
  const dunk = sh.action === 'dunk', bx = basketX(sh.team), T = A.tgt || sh.pos, x = dunk ? bx : lerp(T.x ?? sh.pos.x, bx, 0.35), z = dunk ? 0 : (T.z ?? sh.pos.z) * 0.65;
  const left = relLeft(A, sh.A.an.f), lead = blockLead(p) + (dunk ? -0.05 : 0.02), d = hyp(x - p.pos.x, z - p.pos.z);
  if (left > lead + 0.03) { p.contestT = Math.min(0.05, left - lead); return true; }
  if (d < (speedOf(p) > 2.2 ? 1.35 : 1.05) && left > lead * 0.5 && canAct(p)) {
    if (p.rimAct !== A) { p.rimAct = A; p.rimGo = Math.random() - 0.24 * paintD(p.team) < (p === nearestOpp(sh)[0] || p.rimT > 0 ? 0.42 + 0.26 * p.blk : 0.10 + 0.14 * p.blk); }
    if (p.rimGo) contestJump(p, sh, { x, z }); else p.handsUp = 0.65; return true;
  }
  if (left > lead * 0.5) { p.contestT = 0.04; p.handsUp = Math.max(p.handsUp || 0, 0.2); return true; }
  p.handsUp = 0.65; return true;
}
function contestJump(p, sh, at = null) { const d = hyp(sh.pos.x - p.pos.x, sh.pos.z - p.pos.z), yaw = dirTo(p, sh.pos.x, sh.pos.z), ta = at ? dirTo(p, at.x, at.z) : yaw, go = at ? clamp(hyp(at.x - p.pos.x, at.z - p.pos.z) - 0.45, 0, speedOf(p) > 2.2 ? 0.55 : 0.32) : clamp(d - (p.upAt > 0 ? 0.92 : 0.72), 0, speedOf(p) > 2.2 ? 0.5 : 0.28); const run = speedOf(p) > 2.6 && go > 0.2, v = p.num % 3, clip = run ? 'gb1' : ['gb4', 'gb5', 'gb3'][v], bs = ball.holder === sh ? ball.pos : sh.pos, side = (bs.x - p.pos.x) * Math.cos(yaw) - (bs.z - p.pos.z) * Math.sin(yaw), left = Math.abs(side) > 0.07 ? side > 0 : p.num % 2 === 0; act(p, 'block', clip, { from: run ? 17 : [6, 4, 5][v], mir: left, key: 'apex', gain: 1.5, hs: p.A.an.hopFor(clip, 'apex', (0.44 + 0.09 * p.blk) * p.jmp, 1.14), rate: 1.14, tgt: { x: p.pos.x + Math.sin(ta) * go, z: p.pos.z + Math.cos(ta) * go, yaw }, on: k => { if (k === 'land') p.landT = 0.2; } }); p.act.maxWarp = 1.4; p.act.leap = 0.35; p.act.to = Math.min(p.act.to, p.act.ev.land + 9); p.reachBall = left ? 0 : 1; } // 用離球近的那隻手去擋，另一隻手放低
// 球在 0.3 秒內會到身邊、高度拿得到：雙手先伸過去迎球
const _lr = [null, null]; const _open = { holder: { actT: 1 } };
function looseReach(p, c, s, dt) {
  // The arm pose is evaluated before the ball steps. On a descending
  // rebound the old point can already be above the palms by 20 cm.
  const tap=S.phase==='live' && S.poss<0 && S.tip?.res && ball.state==='loose';
  const next=tap || S.phase==='live' && (ball.missed || ball.state==='shot') ? dt : 0;
  // Allow the reaching forearms to lead a fast descending board
  // by the response time of the target filter, including short steps.
  // At the jump circle a descending tap can fall by an entire ball
  // diameter between two frames. Lead the arm filter, without changing
  // the flight or awarding possession to the intended receiver.
  const lead=tap ? next+.017*smooth(1.5,4.6,-ball.vel.y) :
    next && (ball.missed || ball.state==='shot') && ball.vel.y<-3 ? Math.max(next,.019) : next;
  for (let t = lead; t <= 0.3; t += 0.05) { const B = ballAt(t, _B); if (B.y < 0.55 || B.y > p.reach + 0.05 || hyp(B.x - p.pos.x - p.vel.x * t, B.z - p.pos.z - p.vel.z * t) > 0.72) continue; const w = smooth(0.32, 0.08, t);
    // The target is already filtered. Share the load with the same
    // elbow response used for passes, before the rebound drops below
    // a standing player's wrists. Keep dead ball returns separate.
    const board=next && ball.missed && !tap ?
      smooth(1.58,2.04,B.y)*smooth(2.5,4.7,-ball.vel.y) : 0;
    // The secondary arm filter advances in 60 Hz steps. Only its
    // fractional step needs help meeting a fast drop. A full step
    // already reaches the ball and must still absorb the impact.
    const catchUp=board ? board*smooth(1/60,1/120,dt) : 0;
    const meet=tap ? .51*w : next && ball.missed ? (.60+.39*catchUp)*w : 0;
    _lr[0] = { x: B.x + c * BALL_R, y:B.y, z: B.z - s * BALL_R, w, meet, board, catchUp, hl: 0.02, n: [-c, 0.1, s] };
    _lr[1] = { x: B.x - c * BALL_R, y:B.y, z: B.z + s * BALL_R, w, meet, board, catchUp, hl: 0.02, n: [c, 0.1, -s] };
    return true;
  }
  return false;
}
// 伸手：接球、抄截、干擾、封阻、卡位、擋拆
import {receiveHands,outletFacing} from './receive.js';
function arms(p, dt) {
  p.A.an.receiveLow=0;
  if(p.act?.floorBend)p.act.floorBend=0;
  if(p.handsUp>0)p.handsUp=Math.max(0,p.handsUp-dt);
  const A = p.A; if (p.action === 'hang' || p.unhook) return; if (p.xreach) { A.reach[0] = p.xreach[0]; A.reach[1] = p.xreach[1]; if (!S.rb) p.xreach = null; return; } let L = null, R = null; const s = Math.sin(p.facing), c = Math.cos(p.facing), k = A.k, ps = ball.pass;
  const incoming=ball.state==='pass' && ps?.to===p && !ps.lob;
  const showing=S.phase==='live' && !p.action && ball.holder?.passTo===p &&
    ball.holder.action==='pass' && ball.holder.passKind!=='oop';
  if(S.phase==='ft' && S.ft?.b?.to && S.ft.shooter===p){
    const pair=ftTargets(p,s,c);
    L=pair[0];R=pair[1];
  }else if(incoming || showing){
    const pair=receiveHands(A,BN.UpperChest*3,s,c,ball,incoming?ps:null,dt);
    L=pair[0];R=pair[1];
    if(!p.action)A.an.receiveLow=pair.low;
  }
  else if (p.openH > 0.03 && !p.action && S.phase === 'live' && ball.holder?.team === p.team && ball.holder !== p && !p.screening && !(p.handsUp > 0)) {   // 玩家傳得到我：手先準備好，讓他一眼看得出來可以傳（10i_mates.js）。有人雙手放胸前，有人伸遠離防守者的那隻手給目標
    const pair = receiveHands(A, BN.UpperChest * 3, s, c, _open, null, dt), one = p.uid % 3 === 1 ? (p.openS < 0 ? 1 : 0) : -1;
    for (const h of [0, 1]) { const T = pair[h]; T.w *= p.openH * (one < 0 ? 0.9 : one === h ? 1 : 0); if (one === h) { const g = h ? -1 : 1; T.x += (c * g * 0.16 + s * 0.06) * k; T.z += (-s * g * 0.16 + c * 0.06) * k; T.y += 0.14 * k; } T.hl = 0.09; }
    L = pair[0]; R = pair[1];
  }
  else if (p.action === 'steal' && ball.holder) { const u = Math.sin(clamp(p.actT / 0.34, 0, 1) * Math.PI), T = { x: ball.pos.x, y: Math.max(0.5, ball.pos.y), z: ball.pos.z, w: u, hl: 0.02 }; if (p.stealHand) R = T; else L = T; }
  else if ((p.action === 'block' || p.reachBall === 2 && (p.action === 'rebound' || p.action === 'dunkcatch')) && p.act) { const f = A.an.f, e = p.act.ev, w0 = (p.tipped ? smooth(e.off + 2, e.apex - 1.5, f) : smooth(e.off - 1, e.off + 4, f)) * (1 - smooth(e.apex + (p.reachBall === 2 ? 5 : 2), e.apex + (p.reachBall === 2 ? 9 : 6), f)), sh = (h) => { const i = (h ? BN.RArm : BN.LArm) * 3, P = A.body.P, bx = ball.pos.x - P[i], by = Math.max(0.35, ball.pos.y - P[i + 1]), bz = ball.pos.z - P[i + 2], l = hyp(bx, by, bz) || 1, r = (A.aA + A.aB) * 0.97, m = Math.min(1, 0.75 / Math.max(0.01, hyp(bx, bz))), ux = bx * m, uz = bz * m, uy = Math.max(by, 0.5), q = hyp(ux, uy, uz), gap = Math.max(0, l - r), w = w0 * (p.tipped || p.lobTip ? 1 : smooth(0.7, 0.15, gap)); return { x: P[i] + ux / q * r, y: P[i + 1] + uy / q * r, z: P[i + 2] + uz / q * r, w, hl: 0.02 }; }; if (p.reachBall === 2) { L = sh(0); R = sh(1); } else if (p.reachBall) R = sh(1); else L = sh(0); }
  else if (p.tipT > -0.3 && p.action === 'rebound' && p.jy > 0.05) { const w = smooth(-0.3, -0.12, p.tipT), bx = basketX(p.team), P = A.body.P, up = h => { const i = (h ? BN.RArm : BN.LArm) * 3, x = bx - P[i], z = -P[i + 2], l = hyp(x, z) || 1, r = (A.aA + A.aB) * 0.94, m = Math.min(1, 0.5 / l); return { x: P[i] + x * m * r * 0.9, y: P[i + 1] + r * 0.9, z: P[i + 2] + z * m * r * 0.9, w: w * (h === (p.lefty ? 0 : 1) ? 1 : 0.75), hl: 0.02, n: [x / l * 0.5, 0.85, z / l * 0.5] }; }; L = up(0); R = up(1); }
  else if (p.act && p.act.gw && (p.action === 'rebound' || p.action === 'pickup' || p.action === 'dive' || p.action === 'save') && !ball.holder) {
    const floor=p.action==='pickup' && floorPickup();
    const frames=p.act.ev.grab-A.an.f;
    const lead=p.action==='pickup' && (floor || ball.missed || ball.pass?.deflected);
    const left=Math.max(lead?dt:0,frames/30/Math.max(.5,p.act.r || 1));
    if(frames>-(floor?3.6:1.2) && left<.34){
      const B=ballAt(left,_B),w=smooth(.34,.10,left);
      if(floor){
        p.act.floorBend=w*smooth(.34,.155,B.y);
        p.act.floorReach=A.aA+A.aB+B.y+.052;
        // Scoop over the upper quadrants. Reaching beneath a ball on
        // the hardwood can put both palms past full arm extension.
        const hand=h=>{
          const side=h?-1:1;
          const dx=side*c*.71-s*.30,dz=-side*s*.71-c*.30;
          return {x:B.x+.14*dx,y:B.y+.088,z:B.z+.14*dz,
            n:[-dx,-.64,-dz],w:w*Math.sqrt(p.act.gw[h]),hl:.009,meet:w};
        };
        L=hand(0);R=hand(1);
      }else{
        L={x:B.x+c*BALL_R,y:B.y-.02,z:B.z-s*BALL_R,w:w*p.act.gw[0],hl:.012,n:[-c,.12,s]};
        R={x:B.x-c*BALL_R,y:B.y-.02,z:B.z+s*BALL_R,w:w*p.act.gw[1],hl:.012,n:[c,.12,-s]};
      }
    }
  }
  else if (p.swat && (!p.action || p.swat.done!=null && p.action==='pickup')) {   // 快出界的球：離球近的那隻手伸出去撥（10k_saves.js）
    const W=p.swat,P=A.body.P,b=ballAt(Math.max(0,W.t),_B),h=W.h??(W.h=(b.x-p.pos.x)*c-(b.z-p.pos.z)*s>0?0:1),i=(h?BN.RArm:BN.LArm)*3;
    const x=b.x-P[i],y=b.y-P[i+1],z=b.z-P[i+2],d=hyp(x,y,z)||1,r=Math.min(Math.max(.1,d-BALL_R*.8),(A.aA+A.aB)*.985)/d,V=ball.vel,v=hyp(V.x,V.z)||1;
    let target={x:P[i]+x*r,y:P[i+1]+y*r,z:P[i+2]+z*r,w:smooth(0,.1,W.age)*smooth(-.14,-.04,W.t),hl:.018,n:[-V.x/v*.9,.2,-V.z/v*.9]};
    if(W.done!=null){const q=(A.aA+A.aB)*.9,u=smooth(0,.14,W.done);target={x:P[i]+q*W.dx*(.55+.35*u),y:P[i+1]+q*(-.05+.42*u),z:P[i+2]+q*W.dz*(.55+.35*u),w:1-smooth(.1,.24,W.done),hl:.035,n:[W.dx*.85,.35,W.dz*.85]};}
    if(h)R=target;else L=target;
  }
  else if (p.lane && ball.state==='pass' && p.lane.ps === ball.pass && !p.action && p.lane.tc > -0.1) { // 撈傳球：離球近的那隻手伸出去；沒撈到的話差一點點
    // Leave a ball radius in front of the reaching shoulder. Catch
    // the far hemisphere so a pass crossing the body can roll onto
    // the palm instead of driving through the fingertips.
    const q=p.lane,V=ball.vel,P=A.body.P;
    const b=ballAt(Math.max(0,q.tc),_B);
    const dx=b.x-p.pos.x,dz=b.z-p.pos.z;
    const h=q.h??(q.h=dx*c-dz*s>0?0:1),i=(h?BN.RArm:BN.LArm)*3;
    const dist=hyp(b.x-P[i],b.y-P[i+1],b.z-P[i+2])||1;
    const reach=q.ok?Math.max(.06,dist-BALL_R)/dist:Math.min(dist-.30,(A.aA+A.aB)*.96)/dist;
    const roll=q.ok?.08/(hyp(V.x,V.z)||1):0;
    const target={x:P[i]+(b.x-P[i])*reach+V.x*roll,
        // A late reach trails below the flight line. Leave room for
        // the outstretched fingers, not just the centre of the palm.
        y:P[i+1]+(b.y-P[i+1])*reach-(q.ok?0:.19),
        z:P[i+2]+(b.z-P[i+2])*reach+V.z*roll,
        w:q.early?smooth(.42,.20,q.tc):smooth(.27,.07,q.tc),hl:.02,n:[-V.x/12,.1,-V.z/12]};
    if(h)R=target;else L=target;
  }
  else if ((S.phase === 'live' && (!p.action || p.action === 'steal') && p.noGrabT <= 0 && !ball.holder && (ball.state === 'loose' || ball.state === 'shot' && ball.missed) || !p.action && fetching(p)) && hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) < 2.6 && looseReach(p, c, s, dt)) { L = _lr[0]; R = _lr[1]; } // 沒人的球飛到身邊：雙手迎上去
  else if (p.action === 'rebound' && p.act && ball.holder !== p && A.an.f > p.act.ev.grab + 1.5) { // 沒搶到：手自然放下來
    const P = A.body.P, w = 0.94 * smooth(p.act.ev.grab + 1.5, p.act.ev.grab + 6, A.an.f); for (const h of [0, 1]) { const g = h ? -1 : 1, i = (h ? BN.RArm : BN.LArm) * 3, T = { x: P[i] + (c * g * 0.12 + s * 0.24) * k, y: P[i + 1] - 0.36 * k, z: P[i + 2] + (-s * g * 0.12 + c * 0.24) * k, w, hl: 0.07, n: [-c * g * 0.9, -0.3, s * g * 0.9] }; if (h) R = T; else L = T; } }
  else if (p.handsUp > 0) {
    const P=A.body.P,h=p.num%2,i=(h?BN.RArm:BN.LArm)*3;
    const lift=smooth(0,.28,p.handsUp),r=(A.aA+A.aB)*.94;
    const out=(h?-1:1)*(.14+.13*(1-lift)),front=.53-.18*lift;
    const T={x:P[i]+r*(s*front+c*out),y:P[i+1]+r*(.18+.71*lift),z:P[i+2]+r*(c*front-s*out),
      w:smooth(0,.21,p.handsUp),hl:.048,n:[s-.28*c*out,-.26+.21*lift,c+.28*s*out]};
    if(h)R=T;else L=T;
  }
  else if (p.screening) { const P = A.body.P, u = BN.Hips * 3, f = 0.2 * k; L = { x: P[u] + s * f + c * 0.05, y: P[u + 1] + 0.12 * k, z: P[u + 2] + c * f - s * 0.05, w: 1, hl: 0.06, n: [-s, 0, -c] }; R = { x: P[u] + s * (f + 0.04) - c * 0.05, y: P[u + 1] + 0.2 * k, z: P[u + 2] + c * (f + 0.04) + s * 0.05, w: 1, hl: 0.06, n: [-s, 0, -c] }; }
  else if(S.phase==='live' && !p.action && ball.shot && p!==ctrlShooter() &&
          (ball.state==='shot' || ball.state==='loose' && ball.pos.y>1.5)){
    const prep=A.an.reaction?.prepareRebound(p,ball,distB(p,ball.shot.team),s,c,dt);
    if(prep){L=prep[0];R=prep[1]}
  }
  const meet=p.pairing;
  if(meet?.bump && !p.action && !A.bl.on){
    // Clear the lane between the torsos before driving up from the knees.
    // Put the hands behind the shoulder line, well outside the hips.
    const w=smooth(.025,.21,meet.t)*(meet.st===2?1-smooth(.52,.82,meet.t2):1);
    const up=Math.max(0,meet.pulse);
    const P=A.body.P;
    for(let h=0;h<2;h++){
      const i=3*(h?BN.RArm:BN.LArm),side=h?-1:1;
      const width=(.24+.25*up)*k*side,back=(.10+.12*up)*k;
      const target={x:P[i]+c*width-s*back,y:P[i+1]-(.57-.32*up)*k,
        z:P[i+2]-s*width-c*back,w,hl:.04,n:[s*.68-c*side*.44,-.54,c*.68+s*side*.44]};
      if(h)R=target;else L=target;
    }
  }else if(p.lookQ?.point && p.blOn?.O===A.an.ov && A.an.ov && !A.bl.on && !meet &&
    !p.action && !R && !L && S.phase!=='live' && S.phase!=='inbound'){
    const other=p.lookQ.q,P=A.body.P,hand=p.blOn.O.mir?0:1,i=3*(hand?BN.RArm:BN.LArm);
    const dx=other.pos.x-P[i],dz=other.pos.z-P[i+2],d=hyp(dx,dz);
    const front=(s*dx+c*dz)/Math.max(.01,d);
    if(d>.94 && front>.35){
      const length=.67*k/d,turn=smooth(.35,.72,front);
      const target={x:P[i]+dx*length,y:P[i+1]-.11*k,z:P[i+2]+dz*length,
        w:turn*A.an.ov.w*smooth(0,.25,p.lookQ.t),hl:.065,n:[dx/d,-.42,dz/d]};
      if(hand)R=target;else L=target;
    }
  }
  const post=A.an.postPose?.hands;
  if(post && !L && !R && !p.action && !p.pairR && !A.bl.on){
    L=post[0]; R=post[1];
  }
  if(R && p.tipped && p.action==='block' && S.poss<0 && S.tip?.res){
    // A short tap, not a block that keeps tracking the departing
    // ball. Relax the reach into the original follow-through.
    R.w*=1-smooth(.008,.115,ball.freeT);
  }
  A.reach[0] = L; A.reach[1] = p.pairR || R;
}
const ctrlShooter = () => ball.shot && ball.state === 'shot' && !ball.missed ? ball.shot.shooter : null;
const fakeWindow = .17;
// 後按的鍵優先：前一個動作還沒離地就改做後按的那個；已經在空中就記著，做得到的那一刻馬上做。
//   持球：投籃、上籃起跳前按手掌＝不投了，改傳；跳起來以後按手掌＝出手那一刻把球傳出去（跳傳）
//   防守：起跳封阻前按手掌＝改抄球；已經跳起來＝落地就抄。抄到一半按籃球＝馬上起跳。其他動作做到一半按的鍵也記 0.7 秒
function switchKey(p, dt) {
  const an = p.A.an, X = an.act, ground = !airborne(p) && !(p.jy > 0.02) && (!X || X.ev.off == null || an.f < X.ev.off - 1.5);
  if (ball.holder === p) {
    p.dbuf = null; if (!inp.b2Down || p.released || !['shoot', 'layup', 'dunk'].includes(p.action)) return;
    const dir = inp.mag > 0.3 ? { x: inp.x, z: inp.z } : { x: Math.sin(p.facing), z: Math.cos(p.facing) };
    if (ground && X) { an.endAct(); p.action = null; p.act = p.sh = p.dunk = p.appr = p.outTo = null; an.pin = null; setMeter(0); inp.b1Up = false; requestPass(p, dir, false, inp.passLob); inp.b2Down = false; }
    else if (p.action !== 'dunk') { const q = passTarget(p, dir); if (q && Math.abs(wrap(dirTo(p, q.pos.x, q.pos.z) - p.facing)) < 2.1) { p.outTo = q; buzz(10); } inp.b2Down = false; }
    return;
  }
  p.outTo = null; if (ball.holder && ball.holder.team === p.team) { p.dbuf = null; return; }
  if (inp.b2Down && p.action === 'block' && ground && X) { an.endAct(); p.action = null; p.act = null; p.reachBall = 0; p.dbuf = null; }
  else if (inp.b1Down && p.action === 'steal') { p.action = null; p.dbuf = null; }
  else if ((inp.b2Down && p.action !== 'steal' || inp.b1Down && !['block', 'rebound', 'contest'].includes(p.action)) && !canAct(p) && !downed(p)) p.dbuf = { k: inp.b1Down ? 1 : 2, t: p.action === 'block' || airborne(p) ? 1.2 : 0.7 };
  if (p.dbuf) { p.dbuf.t -= dt; if (p.dbuf.t <= 0) p.dbuf = null; else if (canAct(p) && (p.dbuf.k === 1 || !(p.stealCD > 0))) { if (p.dbuf.k === 1) inp.b1Down = true; else inp.b2Down = true; p.dbuf = null; } }
}
function shotButtonUp(p){
  const h=p.act,q=p.sh,late=ball.state==='shot' && ball.shot?.late;
  if(!q || q.up!=null || !h || p.released && late?.q!==q)return;
  // Score the marker actually displayed before this input tick. In a
  // suspended tab a stale marker is no longer a useful release time.
  const seen=LINK.inSeat ? clamp(inp.upT ?? q.t,q.t-.24,q.t+.24) : q.shown!=null && q.t-q.shown<.08 ? q.shown : q.t;
  if(p.released){q.up=seen;settleLate(ball.shot);return}
  // 上籃：離最高點還早就放開＝點一下就走，不看時機
  if(q.lay){if(q.T-seen>Math.max(.2,3.2*q.win)){q.tap=true;q.up=q.T}else q.up=seen;return}
  if(q.t+(q.held||0)<fakeWindow && p.action==='shoot' && seen<q.T-q.win){
    if(S.phase==='contest3' || (h.fadeAway && !h.fadeAway.turn) || p.fade && p.shotKind!=='jump'){
      q.tap=true;q.up=q.T;
    }else pumpFake(p);
  }else{
    q.up=seen;
    const left=q.T-q.up;
    if(left>.12)h.rush=clamp(1+(left-.12)*1.5,1,1.22);
  }
}
// The shot button can go down on the last flight frame. At that
// instant the user often still controls the passer. Keep the press on
// the ball, including quick taps, until the intended player secures it.
function readQuickShot(p){
  // A pass can be winding up when the next shot is requested.
  // Carry one press through release, flight and catch. Never set a
  // second player buffer that could fire on a later possession.
  if(shotOnPass(p)){
    if(inp.b1Down){
      p.preShot={seat:LINK.inSeat||null,down:S.gameT};
      inp.b1Down=false;
    }
    if(inp.b1Up && p.preShot)p.preShot.up=S.gameT;
  }
  const pass=ball.state==='pass' && ball.pass;
  if(expectCatch(pass,p)){
    if(inp.b1Down){
      pass.quickShot={seat:LINK.inSeat||null,down:S.gameT};
      inp.b1Down=false;
    }
    if(inp.b1Up && pass.quickShot)pass.quickShot.up=S.gameT;
  }
  const q=p.quickShot;
  if(!q)return null;
  if(ball.holder!==p || q.seat!==(LINK.inSeat||null) || inp.b1Down || inp.b2Down ||
     inp.lob || inp.b4Down || (q.holdAfterTip && !inp.b1) || S.gameT-p.catchT>.20){
    p.quickShot=null;
    return null;
  }
  if(inp.b1Up)q.up??=S.gameT;
  if(!canAct(p))return null;
  p.quickShot=null;
  // Ignore an early tap on a long outlet in the backcourt. A held button
  // starts the normal meter on the catch, never before the ball arrives.
  if(!inp.b1 && !inp.b1Up &&
     (q.up==null || S.gameT-q.up>.22 && distB(p)>=10.5))return null;
  return q;
}
function think(p, dt, ch) { // 決定這一格要做什麼：回傳移動意圖
  const user = isUser(p), live = S.phase === 'live', A = p.A, an = A.an;
  p.slowT -= dt; p.stealCD -= dt; p.noGrabT -= dt; p.landT -= dt; p.moveCD -= dt; p.openT -= dt; p.boxedT = (p.boxedT || 0) - dt; p.beatBoxT = (p.beatBoxT || 0) - dt; p.closeT = (p.closeT || 0) - dt; p.vcutT = (p.vcutT || 0) - dt; p.relocT = (p.relocT || 0) - dt; p.pumpT = (p.pumpT || 0) - dt; p.triT = (p.triT || 0) - dt; p.pumpCD = (p.pumpCD || 0) - dt; p.celebT = (p.celebT || 0) - dt; p.dejT = (p.dejT || 0) - dt; if (p.lastMoveT > 0) { p.lastMoveT -= dt; if (p.lastMoveT <= 0) p.lastMove = null; }
  if (ball.holder === p) p.holdT += dt; if (speedOf(p) < 2.2) p.slowAt = S.gameT; if (!reboundPhase() || p.action) p.boxing = null; if (p.action) p.actT += dt; if (p.sh) { if (p.sh.lay && !p.action) p.sh = null; else { p.sh.t += dt; if (p.sh.lay) aimFinish(p); } }
  const F = 720 / S.qlen; if (live) { p.st.sec += dt; p.sta = Math.max(0.05, p.sta - dt * F * (0.0007 + (p.sprint ? 0.0009 : 0))); }
  if (p.action === 'steal' && p.actT > 0.36) p.action = null;
  if (p.queue) {
    const q = p.queue;
    q.t -= dt;
    if (q.shot) {
      q.age += dt;
      // 背打等球彈回手上時，短按只算到放開的那一格。
      if (user && inp.b1Up) q.releasedAt ??= q.age;
    }
    if (ball.holder !== p || p.action) { p.queue = null; A.bl.rush = 0; }
    else if (!A.bl.fly || q.t <= 0) {
      p.queue = null;
      A.bl.fly = false; A.bl.rush = 0;
      resumeGather(p,q);
      if (q.shot && p.sh) p.sh.held = q.age;
      if (q.releasedAt != null && p.sh && p.sh.up == null) {
        if (p.act?.fadeAway?.turn && q.releasedAt < fakeWindow) pumpFake(p);
        else { p.sh.tap = true; p.sh.up = p.sh.T; }
      }
    }
  }
  if (p.appr) { const q = p.appr; q.t += dt; if (ball.holder !== p || p.action || p.post) p.appr = null; else if (!A.bl.fly) resumeGather(p,q); }
  if(user && inp.b1Up)shotButtonUp(p);
  if (an.act && an.act.az) an.act.tgt.yaw = an.act.az(); if (an.ov && p.passYaw && p.action === 'pass') an.ov.yaw = p.passYaw();
  if (p.action === 'hang') updateHang(p, dt); else if (p.unhook) unhooking(p, dt); if (p.mv) updateMove(p, dt); if (p.sbk) updateStepBack(p, dt); if (p.post || (an.act && an.act.post)) updatePost(p, dt); if (p.follow) updateFollow(p, dt); if (p.pre) { p.pre.t += dt; const Q = p.pre; if (ball.holder !== p || p.action) p.pre = null; else if ((speedOf(p) < Q.max && Q.t > 0.05) || Q.t > 0.3) { Q.done = true; p.moveCD = 0; doMove(p, Q.kind, null, Q.dir, Q.repeat); p.pre = null; } } if (p.fallen) updateFallen(p);
  if(an.cutRead){
    const r=an.cutRead;
    const matched=live && ball.holder===r.p && guardOf(r.p)===p;
    const result=cutStep(r,p,matched ? r.p : null,dt,user);
    if(result){
      an.cutRead=null;
      if(p.biteDir===r.fake)p.biteT=0;
      if(result==='fall' && canAct(p) && fallDown(p,dirTo(p,r.p.pos.x,r.p.pos.z))){
        cast(['ankle'],{pri:6,ttl:.6,yell:'wow',ypr:1,then:[()=>talkFact(Object.assign(new Set(['ankle']),{p}))]});
        sfx.oh();stage.cheer(p.team===1?.8:.4);
      }
    }
  }
  if (p.action === 'layup' && !p.released && !p.clutched && an.act && an.act.air) { if (an.act.clutch) clutchLayup(p); else if (!user && !p._cl) { p._cl = 1; const g = nearestOpp(p)[0]; if (g && airborne(g) && hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z) < 1.1 && Math.random() < 0.4) clutchLayup(p); } } else if (!p.action) p._cl = 0;
  // 無球跑位：被貼身阻絕就後門切；站太久就 V 字切出來要球
  if (live && S.fc && S.poss === p.team && ball.holder && ball.holder !== p && ball.holder.team === p.team && !(p.cutting > 0) && !(p.vcutT > 0) && !p.post && !user) { const g = guardOf(p), hb = ball.holder; if (g) { const gd = hyp(g.pos.x - p.pos.x, g.pos.z - p.pos.z), deny = gd < 1.2 && ((g.pos.x - p.pos.x) * (hb.pos.x - p.pos.x) + (g.pos.z - p.pos.z) * (hb.pos.z - p.pos.z)) > 0.3; if (deny && distB(p) > 4 && canCut(p) && Math.random() < dt * 0.7) { p.cutting = 1.6; p.cutSide = clamp(p.pos.z * 0.15, -1, 1); } else if (gd < 1.6 && !S.screen[p.team] && !S.off?.[p.team] && speedOf(p) < 1.2 && distB(p) > 5 && Math.random() < dt * 0.35) p.vcutT = 1.3; } }
  if (live && S.poss === p.team && !user) helpUser(p, dt); else if (p.openH > 0) p.openH = Math.max(0, p.openH - 5 * dt);   // 玩家拿球時主動配合（10i_mates.js）
  if (live && S.poss === p.team) freeCut(p, dt);   // 沒人防就往籃下切（10e_rotate.js）
  if (p.fkT > 0) { p.fkT -= dt; if (p.fkT <= 0) { p.cutting = 1.7; p.cutT = rand(4, 9); } }
  if (p.cutting > 0) { p.cutting -= dt; p.cutFor = (p.cutFor || 0) + dt; if (p.cutting < 0.3 && p.cutFor < 3.2 && live && ball.holder && isUser(ball.holder) && ball.holder.team === p.team && cutAlive(p)) p.cutting = 0.3; if (p.cutting <= 0) { p.cutWay = null; p.cutFor = 0; } } else if (S.poss === p.team && ball.holder !== p && live) { const US = userStyle(ball.holder); p.cutT -= dt * (1 + 0.8 * US.pass); if (p.cutT < 0) { p.cutT = rand(4, 9) / (clubAI(p.team).move || 1); if (p.idx !== 0 && canCut(p) && S.play[p.team] !== 'post' && Math.random() < (p.canDunk ? 0.75 : 0.5) * (1 - 0.55 * US.drive) + 0.2 * US.pass) { p.cutting = 1.7; p.cutSide = rand(-1.0, 1.0); } } }
  if (p.oop) {
    p.oop.t += dt;
    if (!(ball.state === 'pass' && ball.pass?.to === p)) { cancelLobGrip(p); p.oop = null; }
    else if (canAct(p)) oopJump(p);
    else if (p.action === 'dunkcatch') oopSync(p);
  }
  if (!user && p.contestT > 0) { p.contestT -= dt; if (p.contestT <= 0) { const sh = p.contestOf; if (sh && (ball.holder === sh || (ball.shot && ball.shot.shooter === sh))) { const d = hyp(sh.pos.x - p.pos.x, sh.pos.z - p.pos.z); if (p.bitFake && d < 2.6 && canAct(p)) { p.bitFake = 0; contestJump(p, sh); } else if (['layup', 'dunk'].includes(sh.action) && rimJump(p, sh)); else if (d < (p.rimT > 0 || p.upAt > 0 ? 2.0 : 1.7) && canAct(p) && Math.random() - 0.24 * (sh.action === 'shoot' && sh.shotKind === 'jump' ? lineD(p.team) : paintD(p.team)) < (p.upAt > 0 && sh.action === 'shoot' && fresh(p.team) ? 0.5 + 0.22 * p.blk : p === nearestOpp(sh)[0] || p.rimT > 0 ? 0.42 + 0.26 * p.blk : 0.10 + 0.14 * p.blk)) contestJump(p, sh); else p.handsUp = 0.65; } } }
  if (p.rimT > 0) p.rimT -= dt;
  // 籃板：算準時間起跳
  if (!user && live && canAct(p) && (ball.state === 'loose' || (ball.state === 'shot' && ball.missed)) && ball.pos.y > 1.3 && ball.vel.y < 2.5 && hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) < 2.6) { p.rbT = (p.rbT || 0) - dt; if (p.rbT <= 0) { const off = p.team === ball.lastTeam; p.rbT = 0.05; const gl = off && clubAI(p.team).glass || 0; if (off && (p.boxedT > 0 || Math.random() < 0.6 - 0.4 * gl)) p.rbT = (p.boxedT > 0 ? 0.4 : 0.25) * (1 - 0.45 * gl); else tryRebound(p); } }
  updateDive(p, dt);
  airSave(p); saveTick(p, dt);
  // 球快出界、出界就是對方的球：離得最近的人跳起來救（電腦看情況，玩家按籃球鍵）
  if (!user && live && canAct(p) && !ball.holder && ball.lastTeam === p.team && (ball.state === 'loose' || (ball.state === 'shot' && ball.missed)) && hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) < 3.2) { p.svCD = (p.svCD || 0) - dt; if (p.svCD <= 0) { p.svCD = 0.12; if (Math.random() < 0.7) trySave(p); } }
  // 地板球有人在搶、自己正衝過去又還差一點：撲出去（電腦看情況，玩家按手掌）
  if (live && canAct(p) && ball.state === 'loose' && ball.pos.y < 0.5 && p.noGrabT <= 0) { const d = hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z); if (d > 1.3 && d < 3.6) { if (!user) { p.dvCD = (p.dvCD || 0) - dt; if (p.dvCD <= 0) { p.dvCD = 0.25; const tw = (p.vel.x * (ball.pos.x - p.pos.x) + p.vel.z * (ball.pos.z - p.pos.z)) / d, rival = opp(p).some(q => canAct(q) && hyp(q.pos.x - ball.pos.x, q.pos.z - ball.pos.z) < d + 1.2), mate = teams[p.team].some(q => q !== p && canAct(q) && hyp(q.pos.x - ball.pos.x, q.pos.z - ball.pos.z) < d - 0.3); if (rival && !mate && tw > 1.4 && Math.random() < 0.6) tryDive(p); } } } }
  if (live && canAct(p) && ball.state === 'loose' && ball.pos.y < 0.9 && hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) < 1.9 && p.noGrabT <= 0) { p.rbT = (p.rbT || 0) - dt; if (p.rbT <= 0) { p.rbT = 0.05; startPickup(p); } }
  // 招式還沒做完就先按投籃／傳球：記住，做完馬上接
  if (user && live && p.action === 'rebound' && inp.b1Down && p.actT > 0.08) p.tipQ = 0.55; else if (p.tipQ > 0) p.tipQ -= dt; if (p.tipT > -0.4) p.tipT -= dt;
  if (p.action === 'jab' && an.act && user && (p.buf || inp.mag > 0.4) && an.f > an.act.ev.top - 3) an.endAct();
  if (p.action === 'fake' && an.act && user && an.f > an.act.ev.top + (p.buf ? 3 : 5) && (p.buf || inp.mag > 0.4 && !p.usedDrib)) an.endAct(); /* 假動作收回來就能接下一招 */
  // 球權已經交給玩家，蹲下撿球的動畫還在收尾。沿用招式的按鍵
  // 暫存，等真的站穩再出手。球權或控制權換人時不能補投。
  const pickup=live && p.action==='pickup';
  if(user && ball.holder===p && p.action && (pickup || p.mv || p.sbk || p.pre ||
      p.action==='fake' || p.action==='jab' || p.action==='pfake')){
    if(inp.b1Down)p.buf={
      k:1, t:pickup ? .7 : p.action==='move' && !globalThis.OLDSHOT ? 1.3 : .6,
      pickup, sb:!!p.sbk, read:p.sbk ? null : shotRead(p)
    };
    if(inp.b2Down)p.buf={
      k:2, t:pickup ? .7 : .5, pickup, lob:inp.passLob || inp.sprintHeld || inp.b3,
      dir:inp.mag>.3 ? {x:inp.x,z:inp.z} : null
    };
  }
  if(p.buf){
    const b=p.buf;
    b.t-=dt;
    if(b.k===1 && inp.b1Up)b.up=true;
    if(ball.holder!==p || b.t<=0 || b.pickup && (!live || !user ||
        !pickup && (inp.b1Down || inp.b2Down || inp.b4Down)))p.buf=null;
    else if(canAct(p) && !A.bl.fly){
      p.buf=null;
      if(b.k===1){
        p.sbShot=b.sb;
        startShot(p,b.read ?? shotRead(p));
        p.sbShot=false;
        if(b.up && p.sh){p.sh.tap=true;p.sh.up=p.sh.T}
      }else requestPass(p,b.dir || {x:Math.sin(p.facing),z:Math.cos(p.facing)},false,b.lob);
    }
  }
  const quick=user && (live || S.phase==='inbound') ? readQuickShot(p) : null;
  if (user && live && !globalThis.OLDKEYS) switchKey(p, dt);
  if (user && live) {
    if (ball.holder === p) {
      if ((inp.b1Down || quick) && !p.appr && canAct(p)) {
        startShot(p);
        if(quick && p.sh){
          p.sh.held=Math.max(0,(quick.up??S.gameT)-quick.down);
          // A tap completed in flight gets a normal untimed catch-and-
          // shoot attempt. A tap after the catch is still a pump fake.
          if(quick.up!=null && !inp.b1){p.sh.tap=true;p.sh.up=p.sh.T}
        }
        // In live play both touch edges can arrive in a single 30 Hz
        // tick. Practice starts the shot before think(), live play here.
        if(inp.b1Up && !inp.b1){
          if(p.queue?.shot)p.queue.releasedAt=0;
          else shotButtonUp(p);
        }
      }
      if(inp.lob && !p.action){
      const q=inp.lob;
      if(q!==true && teams[p.team].includes(q) && q!==p && canAct(q) && distB(q)<5.8)doPass(p,q,12.5,true);
      else requestPass(p,inp.mag>.3?inp:null,true);
    } else if (inp.b2Down && !p.action) { const dir = inp.mag > 0.3 ? { x: inp.x, z: inp.z } : { x: Math.sin(p.facing), z: Math.cos(p.facing) }; requestPass(p,dir,false,inp.passLob); } userMove(p, dt); }
    else { if (inp.b1Down && canAct(p)) { const reb = !ball.holder && !(ball.state === 'shot' && !ball.missed); if (reb) { if (!trySave(p) && !startSwat(p)) tryRebound(p, true); } else { const h = ball.holder || (ball.shot && ball.shot.shooter); if (h) { scNote(p, 'df', 'j', 0.95); contestJump(p, h); } } } if (inp.b2Down && !(ball.state === 'loose' && ball.pos.y < 0.5 && tryDive(p, true))) doSteal(p); }   // 手掌：球在地上滾＝撲球，不然就是抄球
  }
  let tgt = null; if (ball.holder === p && !user && live) { const dv = aiHandler(p, dt); tgt = { x: dv.x, z: dv.z, spd: dv.spd ?? 1, sprint: dv.sprint }; }
  if (!user && live && ball.holder && ball.holder.team !== p.team && guardOf(ball.holder) === p && canAct(p) && hyp(ball.holder.pos.x - p.pos.x, ball.holder.pos.z - p.pos.z) < 1.35 && Math.random() < dt * 0.05 * (1 + 1.1 * lineD(p.team)) * p.def * D().steal * (S.quarter >= 4 && S.clock < 30 && S.score[p.team] > S.score[1 - p.team] ? 0.3 : 1)) doSteal(p);
  if (!user && live && ball.holder && ball.holder.team !== p.team) { takeFoul(p); digSteal(p, dt); }
  move(p, dt, tgt, ch, user);
}
// 按住球鞋貼防：面向持球的人，用滑步擋在他和籃框中間（預判他往哪邊走）；搖桿可以再往想去的方向多帶一點。被甩開就轉身直接追
function hugMove(p, h, base, slow) {
  const bx = basketX(h.team), hx = h.pos.x + h.vel.x * 0.16, hz = h.pos.z + h.vel.z * 0.16, dx = bx - hx, dz = -hz, l = hyp(dx, dz) || 1, gap = Math.min(0.92, l * 0.6), m = inp.mag > 0.12 ? Math.min(1, inp.mag) : 0;
  const ex = hx + dx / l * gap - p.pos.x, ez = hz + dz / l * gap - p.pos.z, e = hyp(ex, ez), cap = clamp(3.4 + 0.7 * p.def, 3.7, 4.6) * slow, beat = e > 1.25 || e > 0.5 && speedOf(h) > cap + 0.4;
  if (beat) { p.sprint = true; const v = base * SPRINT * slow; steer(p, ex / e * v, ez / e * v, null, 0.13); return 'free'; }
  let v = Math.min(e * 6.5, cap), vx = e > 0.02 ? ex / e * v : 0, vz = e > 0.02 ? ez / e * v : 0; if (m) { vx = vx * (1 - 0.4 * m) + inp.x * cap * 0.4; vz = vz * (1 - 0.4 * m) + inp.z * cap * 0.4; } v = hyp(vx, vz); if (v > cap) { vx *= cap / v; vz *= cap / v; }
  p.guard = true; steer(p, vx, vz, dirTo(p, h.pos.x, h.pos.z), 0.12); return 'low';
}
// Let eyes lead the turn. A normal basket still needs an immediate transition.
function finishScorer() {
  return S.phase==='dead' && S.pendingEnd && S.next==='end' && S.goal?.slot>=0
    ? teams[S.goal.team][S.goal.slot] : null;
}
function move(p, dt, tgt, ch, user) {
  const goal=p.A.an.goal;
  goal.edgeX=goal.edgeZ=0;
  goal.lobPlant=false;
  // Reserve a toe box at the stripe for the stance and ritual, not
  // while the player is retrieving a miss.
  goal.stripe=S.phase==='ft' && S.ft?.shooter===p && p.ftSpot &&
    !rbFetching(p) && !rbHolding(p) && Math.abs(p.pos.x-p.ftSpot.x)<.82 &&
    Math.abs(p.pos.z)<.87 ? S.attack[p.team]*FT_X : 0;
  const A = p.A, an = A.an, live = S.phase === 'live', h = ball.holder; p.guard = false; p.screening = false; p.sprint = false; if (an.act) return;
  const base = RUN * p.spd * (0.84 + 0.16 * p.sta), slow = (p.slowT > 0 ? 0.42 : 1) * (p.landT > 0 ? 0.5 : 1), mine = h === p, by = dirTo(p, ball.pos.x, ball.pos.z); let mode = 'free';
  if (p.moveOn > 0) { // 運球招式進行中：往招式方向移動
    p.moveOn -= dt; const v = p.moveSpd * p.spd; steer(p, p.moveDir.x * v, p.moveDir.z * v, p.moveKind === 'stepback' ? p.moveFace : null, 0.13); if (p.moveOn <= 0 && p.moveBurst) p.burstT = p.moveBurst; A.setMode('drib'); return; }
  p.burstT = (p.burstT || 0) - dt;
  if (p.pre) { steer(p, p.vel.x * 0.25, p.vel.z * 0.25, null, 0.07); A.setMode('drib'); return; }
  if (p.shoveT > 0) { p.shoveT -= dt; if (!p.action && !isUser(p) && ball.holder !== p) { const g = an.goal; const yieldK=smooth(0,.17,p.shoveT); g.vx = p.shoveX*yieldK; g.vz = p.shoveZ*yieldK; g.tx = g.tz = null; g.yaw = h ? dirTo(p, h.pos.x, h.pos.z) : by; g.hl = 0.08; A.setMode(p.guard || S.poss !== p.team ? 'low' : 'ready'); return; } } // 被頂到：退一步
  if(p.biteT>0){
    const read=an.cutRead,dir=p.biteDir;
    const speed=read?.fake===dir ? read.speed : 3.2;
    p.biteT-=dt;
    steer(p,dir.x*speed,dir.z*speed,h ? dirTo(p,h.pos.x,h.pos.z) : null,.09);
    p.guard=true;
    A.setMode('low');
    if(p.biteT<=0)p.slowT=Math.max(p.slowT,.24);
    return;
  }
  if (p.appr) { const v = Math.max(base * 1.12, Math.min(speedOf(p), base * SPRINT)); steer(p, p.appr.x * v, p.appr.z * v, null, 0.14); p.sprint = true; A.setMode('drib'); return; }
  if (S.rb && rbMove(p)) return;
  if (p.pairing && !p.action) {
    const pair=p.pairing,o=pair.p===p?pair.q:pair.p;
    const yaw=dirTo(p,o.pos.x,o.pos.z);
    // Approach the meeting point together. A fixed walking target
    // and its arrival hysteresis can leave the two players out of reach.
    const dx=o.pos.x-p.pos.x,dz=o.pos.z-p.pos.z,d=hyp(dx,dz)||1;
    const fixed=pair.clip==='pPat'||S.phase==='ft';
    const share=fixed?(pair.p===p?0:1):.5;
    const diff=d-pair.space;
    const gain=Math.abs(diff)<.025?0:clamp(diff*share*5,-.65,1.85)/d;
    steer(p,dx*gain,dz*gain,yaw,.082);
    A.setMode(pair.bump||pair.clip==='pPat'?'free':'rest');return;
  }
  const scorer=finishScorer();
  if(scorer && !p.scripted){
    const delay=an.reaction?.notice ?? .1;
    const target=an.reaction?.exchange?.mate || (p!==scorer && p.team===scorer.team ? scorer:null);
    const turn=target && S.goal.age>.21+delay;
    steer(p,0,0,turn ? dirTo(p,target.pos.x,target.pos.z) : p.facing,.11+delay*.43);
    A.setMode(speedOf(p)>.65?'free':'rest');return;
  }
  const hug = user && inp.sprintHeld && live && h && h.team !== p.team && !airborne(h) && hyp(h.pos.x - p.pos.x, h.pos.z - p.pos.z) < 3.2; // 防守時按住球鞋鍵、離持球的人夠近：貼防
  // Between attempts a shooter who fetched a miss or stepped back
  // on landing must be able to return to the mark before the pass.
  const ftStill = S.phase==='ft' && S.ft?.shooter===p && S.ft.stage!=='setup' &&
    !(S.ft.stage==='between' && !p.action && !mine && !S.ft.b?.serve && !S.ft.b?.to);
  if (ftStill) { steer(p, 0, 0, dirTo(p, basketX(p.team), 0)); mode = p.drib ? 'drib' : mine ? 'hold' : 'free'; }
  else if (p.action === 'pass' || p.action === 'steal') { const g = an.goal; if (p.action === 'steal') { const a = by; steer(p, Math.sin(a) * 1.6, Math.cos(a) * 1.6, a); } else { const stroke=an.ov?.stroke;
      const decel=stroke?Math.pow(.98,60*dt):.98;
      g.vx*=decel;g.vz*=decel;g.tx=null;
      if(stroke){g.tz=null;g.yaw=stroke.hips()} } mode = 'free'; }
  else if (S.phase === 'contest3' && !p.scripted) { steer(p, 0, 0, dirTo(p, basketX(p.team), 0)); mode = mine ? 'hold' : 'free'; }
  else if (p.scripted) { walkTo(p, p.scripted.x, p.scripted.z, 3.4, dirTo(p, basketX(p.team), 0), true); }
  else if (hug) mode = hugMove(p, h, base, slow);
  else if (user && (inp.mag > 0.12 || mine || S.phase === 'tipoff') && S.phase !== 'ft' && !(S.phase === 'inbound' && S.ib && S.ib.thrower === p)) {
    const m = inp.mag > 0.12 ? inp.mag : 0, sprint = inp.sprintHeld && p.sta > 0.15 && m > 0.3; p.sprint = sprint; let v = m === 0 ? 0 : m < 0.55 ? lerp(1.0, 2.4, m / 0.55) : lerp(2.4, base, (m - 0.55) / 0.45); if (sprint || (mine && p.burstT > 0 && m > 0.3)) v = base * SPRINT; if (mine) v *= 0.94; v *= slow; let yaw = null;
    if (S.phase === 'tipoff') { v = 0; yaw = p.tipYaw ?? by; }
    if (p.post) { v = Math.min(v, 1.35); yaw = dirTo(p, basketX(p.team), 0) + Math.PI; const B = V3(basketX(p.team) - p.pos.x, 0, -p.pos.z).normalize(); if (m > 0.2 && inp.x * B.x + inp.z * B.z < -0.5) p.post.away += dt; else p.post.away = 0; if (p.post.away > 0.35 || distB(p) > 5.8 || !mine) p.post = null; }
    else if (mine) { if (m === 0) yaw = dirTo(p, basketX(p.team), 0); if (!p.drib && !p.usedDrib && m > 0 && (live || S.phase === 'practice' || S.phase === 'contestD') && !p.action) startDribble(p); }
    // 輕推後退運球時面向籃框，持球側肩膀略向後收。推滿、衝刺、背打
    // 以及招式、投籃沿用原本的轉向和出手判定。
    if(mine && p.drib && !p.post && !p.action && !sprint && m>.12 && m<.72 &&
       (live || S.phase==='practice')){
      const aim=dirTo(p,basketX(p.team),0);
      if((inp.x*Math.sin(aim)+inp.z*Math.cos(aim))<-.74*m){
        yaw=aim+(A.hand?-.34:.34);
        v=Math.min(v,2.24);
      }
    }
    // 已經收球（運過球、或做了投籃假動作）還拿著球：不能再走，只能原地轉身（軸心腳），不然就是抱著球跑＝走步
    const piv = mine && !p.drib && p.usedDrib && !p.action && !p.post && (live || S.phase === 'practice' || S.phase === 'contestD'); if (!piv) p.pvYaw = null;
    if (piv) { v = 0; if (m > 0.2) p.pvYaw = Math.atan2(inp.x, inp.z); if (p.pvYaw != null) yaw = p.pvYaw;
      // 頭兩次推搖桿想走時，用字幕提醒一下規則（收球後只能轉身）
      if (m > 0.6 && live && !AUTO && (PB.pvn || 0) < 2 && S.gameT - (PB.pvT ?? -99) > 25) { PB.pvn = (PB.pvn || 0) + 1; PB.pvT = S.gameT; say('已經收球不能再走：推搖桿是原地轉身，手掌傳球、籃球出手'); } }
    else if (live && h && h.team !== p.team) { const d = hyp(h.pos.x - p.pos.x, h.pos.z - p.pos.z); if (d < 3.2 && !sprint) { p.guard = true; v = Math.min(v, 3.5); yaw = dirTo(p, h.pos.x, h.pos.z); } else if (m === 0) yaw = by; } else if (!mine && m === 0 && S.phase !== 'tipoff') yaw = by;
    if (mine && live && !p.drib && !p.action && !p.post && p.holdT > 0.12) v = 0;
    steer(p, inp.x / (inp.mag || 1) * v, inp.z / (inp.mag || 1) * v, yaw, 0.15);
  } else {
    tgt = tgt || aiTarget(p, ch); const dx = tgt.x - p.pos.x, dz = tgt.z - p.pos.z, d = hyp(dx, dz), onBall = live && h && h.team !== p.team && (S.defense[p.team] === 'zone' && S.fc && fresh(p.team) ? S.zoneBall : guardOf(h)) === p, man = manOf(p), dMan = man ? hyp(man.pos.x - p.pos.x, man.pos.z - p.pos.z) : 9;
    if(onBall && h.post && !user && S.defense[p.team]!=='zone' && !tgt.out && !tgt.run){
      const mark=markPost(p,h,basketX(h.team),slow);
      if(mark){
        p.guard=true;
        an.brk=an.stay=an.pvOn=false;
        an.pvH=-1;
        steer(p,mark.vx,mark.vz,mark.yaw,.106);
        A.setMode('low');
        return;
      }
    }
    let onbT = false; const tight = (ball.state === 'pass' && ball.pass && ball.pass.to === p) || ball.state === 'loose' || ball.state === 'shot' || !live || mine; let v = base * tgt.spd * slow * (mine ? 0.92 : 1), sprint = !!tgt.sprint && d > 1.2; if (sprint || p.burstT > 0) v = base * SPRINT * slow * (mine ? 0.92 : 1); if (live && S.poss === 1 - p.team) v *= 1 + 0.04 * lineD(p.team);   // 防守型的球隊腳步快
    p.sprint = sprint; if (live && S.poss === p.team && !mine && d < 3.5 && !sprint && !(p.cutting > 0) && !(p.vcutT > 0)) v = Math.min(v, 1.1 + d * 1.1); if (!live && S.phase !== 'inbound' && !sprint) v = Math.min(v, d > 5 ? 3.2 : 1.7); if (S.phase === 'inbound' && S.poss !== p.team && d < 5) v = Math.min(v, 3.4);
    let face = null, keep = false;
    if (S.phase === 'ft' && S.ft) face = dirTo(p, basketX(S.ft.team), 0);
    else if (p.boxing) { face = dirTo(p, basketX(p.boxing.team), 0); const far = !globalThis.OLDBOX && d > 0.95; keep = d < (far ? 0.95 : 1.6); p.guard = !far; if (!far) v = Math.min(v, 3.4); }   /* 還沒到位先用跑的搶到他前面，到了才轉身用屁股頂住 */
    else if (p.post && mine) { face = dirTo(p, basketX(p.team), 0) + Math.PI; keep = true; v = Math.min(v, 1.35); }
    else if (mine && S.phase==='inbound' && S.ib) {
      // Back into the spot facing the cutters, leaving the last step for balance.
      face=Math.atan2(S.ib.inward.x,S.ib.inward.z);
      keep=d<1.85;
      if(keep){
        // Brake through the last step. After reaching the mark, let
        // the player settle instead of chasing it back across the line.
        // A planted step can coast back toward the line after the
        // five-second count starts. The normal 34 cm arrival margin
        // then keeps the feet still even when the stance is no longer
        // legal. Take the recovery step without resetting the clock.
        const depth=inboundDepth(S.ib);
        if(depth<.56*p.scale)p._arr=false;
        const set=S.ib.at && d<1 && depth>.62*p.scale;
        v=set?0:Math.min(v,.52+d*1.25);
      }
    }
    else if (mine) face=dirTo(p,basketX(p.team),0);
    else if (S.poss !== p.team && S.poss >= 0 && (live || S.phase === 'inbound')) { const f = tgt.face || h; face = f ? dirTo(p, f.pos.x, f.pos.z) : by; const fast = man && speedOf(man) > 3.7, WL = live ? lineD(p.team) : 0;   /* WL：防守型的球隊滑步快、黏得住 */ if (live && (onBall ? dMan < 4.2 : dMan < 3.0 || distB(p, 1 - p.team) < 6.5) && d < 2.6 && !(fast && d > 1.0) && !(tgt.run && d > 0.9)) { p.guard = onBall || dMan < 2.4; keep = true; v = Math.min(Math.max(v, 1.5), onBall ? 3.6 + 0.8 * WL : 3.0 + 1.1 * WL); if (!onBall && !p.guard) v = Math.min(v, 2.4 + 1.1 * WL); } if (tgt.out) { keep = tgt.out < 3.2; p.guard = false; v = tgt.out * slow; } if (tgt.onb != null && d < 2.4) { p.guard = true; keep = tgt.onb < 3.4 || d < 0.35; v = clamp(d * (3.4 + 2 * WL) + tgt.onb * (0.8 + 0.15 * WL), 1.0, (tgt.onb > 3.2 ? 5.6 : 4.1) + 0.3 * WL) * slow; onbT = true; } if (tgt.lunge) { p.guard = true; v = clamp(1.0 + d * (3.4 + WL), 1.0, 4.4) * slow; keep = v < 3.7; } }
    else face = S.phase === 'tipoff' && p.tipYaw != null ? p.tipYaw : by;
    if (!live && !mine) { const lq = p.lookQ ? p.lookQ.q : p.chat ? p.chat.q : null; if (lq && lq.A) face = dirTo(p, lq.pos.x, lq.pos.z) + (p.chat ? (p.num % 2 ? 0.35 : -0.35) : 0); }
    if (isScreening(p)) { p.screening = true; p.guard = true; const sc = S.screen[p.team], o = S.off && S.off[p.team], bk = bookOf(p), g = guardOf(sc && sc.screener === p ? sc.handler : bk && bk.pk ? bk.who[bk.pk.for] : o.run); if (g) { face = dirTo(p, g.pos.x, g.pos.z); keep = true; } }
    // A short return can arrive in 0.21 s. Open the shoulders as the
    // passer gathers, while completing the same cut. A slow cutter
    // otherwise turns their back and has to field a shirt deflection.
    if(S.phase==='inbound' && h?.passTo===p && h.action==='pass' && !p.action){
      face=dirTo(p,h.pos.x,h.pos.z);
      keep=true;
    }
    if(live && h?.passTo===p && h.action==='pass' && !p.action){
      // Only the passer sells the look-off. The receiver still sees
      // the gather and can open the near shoulder on the cut.
      const kind=h.passKind;
      const range=kind==='lookaway'?7.6:kind==='behind'?5.4:
        kind==='passC' || kind==='shovel' || kind==='passB'?3.25:0;
      if(range && hyp(h.pos.x-p.pos.x,h.pos.z-p.pos.z)<range &&
         speedOf(p)<(kind==='lookaway'?3.8:2.6)){
        face=dirTo(p,h.pos.x,h.pos.z);
        keep=true;
      }
    }
    if(ball.state==='pass' && ball.pass?.to===p){
      const ps=ball.pass;
      face=by;keep=d<1.1;
      if(p.oop && ps.lob){
        // A lob is caught on the jump. Run toward the plant first,
        // instead of shuffling backwards in a chest-pass reception.
        face=p.oop.o?.yaw ?? dirTo(p,basketX(p.team),0);
        keep=d<.78;
      }
      // On a sprint the last metre is too late for a near half-turn.
      // Show the inside shoulder as the pass comes up the backcourt.
      if(ps.kind==='behind' && !ps.deflected && ps.T-ps.t<.44 && speedOf(p)<2.6){
        face=Math.atan2(-ball.vel.x,-ball.vel.z);
        keep=true;
      }
      if((S.phase==='inbound' || ps.kind==='outlet' || ps.kind==='lookaway') && !ps.deflected && ps.T-ps.t<.90){
        face=outletFacing(ps,ball.vel,p.facing);
        keep=true;
      }
    }
    if (mine && live && !p.drib && !p.usedDrib && !p.action && d > 0.5 && p.holdT > 0.12 && !(p.pumpT > 0) && !(p.triT > 0)) startDribble(p);
    if (mine && live && !p.drib && !p.action && (p.usedDrib || p.holdT > 0.12)) v = 0;
    const lineup=S.phase==='ft' && p.ftSpot && S.ft?.shooter!==p && !p.action;
    if(lineup){
      // Jog on the long return after a whistle. Square up early and
      // brake inside the last stride instead of jogging through it.
      v=Math.min(base*.85,Math.max(.5,.36+1.96*d),2.15+smooth(1,5,d)*1.16);
      if(d<1.25)keep=true;
      if(d>.285)p._arr=false;
    }
    const atLine=S.phase==='ft' && S.ft?.shooter===p && d<2.1;
    const resetFeet=atLine && ftToes(p,S.attack[p.team])>FT_X-.112*p.scale;
    if(atLine){
      // Open the stance and shorten the approach. The normal arrival
      // tolerance can carry a forefoot over the stripe on a long walk.
      keep=true;
      if(S.ft.b?.serve || S.ft.b?.to || S.ft.stage==='aim')v=0;
      else{
        v=Math.min(v,.24+d*1.31);
        if(d>.25){
          p._arr=false;
          v=Math.max(v,.82);
        }
      }
    }
    const run=!globalThis.NCR && tgt.chase!=null && ball.state==='loose' && !p.action;
    if(run){v=base*SPRINT*slow;face=d<.6 || hyp(ball.pos.x-p.pos.x,ball.pos.z-p.pos.z)<1.7 && speedOf(p)<3 ? by : null;keep=false;p.guard=false;p.sprint=true;}
    walkTo(p, tgt.x, tgt.z, v, face, tight || onbT || !!(p.space?.snug && live && h && S.poss===p.team), keep);
    if(run)chaseRun(p,tgt,d,v);
    if(lineup && d<1.8){
      an.goal.hl=.108;
      if(d<.79)an.goal.tx=an.goal.tz=null;
    }
    if(atLine){
      an.goal.hl=.093;
      // The trajectory predictor can already be at the mark while
      // the stance foot is still a half-step short. Finish on foot.
      if(d<.85)an.goal.tx=an.goal.tz=null;
      if(v>0 && resetFeet){
        const s=S.attack[p.team];
        // A walk cycle needs an actual recovery step to release
        // the loaded foot. A very slow shuffle keeps it planted.
        an.goal.vx=-s*Math.max(.9,-s*an.goal.vx);
        an.goal.hl=.084;
      }
    }
    if(mine && S.phase==='inbound' && keep){
      an.goal.hl=.105;
      // After a pickup and half-turn, the movement predictor may
      // already be behind the baseline while the planted foot isn't.
      // Keep the last backward step aimed from the actual stance.
      if(d<.95 && inboundDepth(S.ib)<.56*p.scale){
        const g=an.goal;
        g.tx=g.tz=null;
        // A slow shuffle can keep the same shoe loaded indefinitely.
        // Take a short recovery step along the clear path the crowd
        // solver picked. Preserve lateral avoidance and the facing.
        const pace=hyp(g.vx,g.vz);
        if(S.ib.w>1.5 && pace>.2 && pace<1.01){
          const k=1.01/pace;
          g.vx*=k;
          g.vz*=k;
          g.hl=.084;
        }
      }
    }
    if(p.oop && !p.action)an.goal.hl=Math.min(an.goal.hl,.135);
  }
  // See the gather before the ball arrives. A jumper returning from
  // the tip can be a half turn away from a 210 ms return pass.
  const receiver=live && h?.passTo===p && h.action==='pass' && !p.action &&
    (h.passKind==='passC' || h.passKind==='shovel' || h.passKind==='passB');
  an.goal.yhl=receiver && speedOf(p)<2.6 && hyp(h.pos.x-p.pos.x,h.pos.z-p.pos.z)<3.25 ? .14 : 0;
  // A runner who has not yet shown the inside shoulder can be over
  // a radian behind the lane as the last stride slows. Finish the
  // turn during that stride, never by spinning a stationary catch.
  const lead=live && ball.state==='pass' && ball.pass;
  an.goal.openLane=lead && lead.kind==='outlet' && lead.to===p && !lead.deflected &&
    an.goal.yaw!=null && !p.action ? smooth(.55,.31,lead.T-lead.t)*
      smooth(.78,1.29,Math.abs(wrap(an.goal.yaw-p.facing))) : 0;
  an.goal.gather=false;
  an.goal.lobPlant=!!p.oop && !p.action;
  if(mine && p.queue?.shot && !p.appr){
    // Start gathering on the last bounce. At full speed the old
    // quarter-second wait could carry the plant behind the backboard.
    const d=distB(p);
    if(d<1.35 || d<2.55 && (p.queue.drive || p.queue.power)){
      const k=smooth(.9,2.55,d);
      // A late press must load the plant *during* the final bounce.
      // Continuing at running speed carries the shoulder past the
      // glass before the other hand can secure the ball.
      const plant=smooth(1.3,.55,d);
      an.goal.gather=true;
      an.goal.vx*=k;
      an.goal.vz*=k;
      an.goal.hl=Math.min(an.goal.hl,.075-.035*plant);
      an.goal.gatherBrake=plant;
    }
  }
  const gs = hyp(an.goal.vx, an.goal.vz); if (mine) mode = p.drib ? 'drib' : gs > 0.3 ? 'free' : (live || S.phase === 'practice' || S.phase === 'contest3' || S.phase === 'contestD') && speedOf(p) < 1.2 ? 'tri' : 'hold'; /* 比賽中拿著球站定＝三威脅姿勢 */ else if (p.oop && !p.action) mode=gs>.7?'free':'ready'; else if ((ball.state === 'pass' && ball.pass && ball.pass.to === p) || (S.phase==='ft' && S.ft?.b?.to && S.ft.shooter===p)) mode = 'recv'; else if (p.guard) mode = 'low'; else if (mode === 'free' && !p.scripted) mode = S.phase === 'tipoff' ? 'low' : p.follow && gs < 0.4 ? 'rest' /* 剛投完、手還舉著看球：站直，不要馬上蹲成預備姿勢 */ : live || S.phase === 'inbound' || (S.phase === 'ft' && p.ftSpot && distB(p, S.ft ? S.ft.team : p.team) < 6) ? 'ready' : 'rest'; if (live && !mine && an.goal.yaw != null && gs > (A.mode === 'low' ? 0.6 : 1) && (mode === 'low' || mode === 'ready' && S.poss === 1 - p.team)) { mode = 'low'; openHips(p, an.goal); } /* 防守時面向著球移動＝蹲低滑步（預備姿勢那一組沒有橫移的動作，會站在原地） */ A.setMode(mode); an.brk = mine && !p.drib && !p.action && gs < 0.3 && live; an.stay = mine && !!p.drib && !p.action && gs < 0.05 && !(p.moveOn > 0) && !p.pre && live; an.pvOn = mine && mode === 'tri' && !p.action && !p.post && (an.pvOn || speedOf(p) < 0.35); if (an.pvOn) pivotObstacles(p,an); if (!mine || p.drib || p.action) an.pvH = -1; if (user && live || p.upAt > 0 && S.gameT >= p.upAt && !p.action || tgt && tgt.onb != null && !p.action) an.goal.am = 9; // 沒球時：比賽中屈膝準備，死球時放鬆站
}
// A stationary player must be able to step around a planted foot
// before passing back to the official, even outside a live possession.
function pivotObstacles(p,an){
  const O=an.pvObs || (an.pvObs=[]);
  O.length=0;
  for(const q of players){
    if(q===p || !q.onCourt || !q.A || downed(q))continue;
    if(hyp(q.pos.x-p.pos.x,q.pos.z-p.pos.z)<1.9)
      O.push(q.pos.x,q.pos.z,.34*(p.scale+q.scale));
  }
}
// 防守移動時的身體方向。真人防守往後退會打開髖部、身體斜四十五度左右，往前上步會側一點身，不會正對著人直直倒退；動作庫裡的防守腳步也都是橫的和斜的。
// 原本面向一直正對持球人，往正後方退時挑不到接得上的動作，人就站在原地被切過去。移動方向跟面向的夾角落在正前、正後附近時，把身體轉開到剛好差 45 度；
// 往哪邊開看身體現在偏哪邊，選了就先用著，不左右搖擺
function openHips(p, g) {
  const r = wrap(Math.atan2(g.vx, g.vz) - g.yaw), a = Math.abs(r), Q = Math.PI / 4; if (a >= Q && a <= 3 * Q) { p.hipS = 0; return; }
  const o = a < Q ? Q : 3 * Q, A = wrap(r - o), B = wrap(r + o), cur = wrap(p.facing - g.yaw), ca = Math.abs(wrap(cur - A)) + 0.3 * Math.abs(A), cb = Math.abs(wrap(cur - B)) + 0.3 * Math.abs(B);
  if (!p.hipS || (S.gameT > (p.hipT || 0) && Math.abs(ca - cb) > 0.5)) { const s = ca <= cb ? -1 : 1; if (s !== p.hipS) p.hipT = S.gameT + 0.5; p.hipS = s; }
  g.yaw = wrap(g.yaw + (p.hipS < 0 ? A : B));
}
import {markPost,stagePost} from './post-contact.js';
function updatePlayers(dt) {
  S.dt = dt; const ch = (ball.state === 'loose' || ball.state === 'shot') ? chasers() : null; if (S.trans) { S.trans.t -= dt; if (S.trans.t <= 0 || S.poss !== S.trans.team || S.phase !== 'live') S.trans = null; }
  const hh=ball.holder;
  userSwitch(hh, dt);   // 玩家操作的人自己上去防別人防的持球人：兩個人換防
  backState(dt);        // 對方快攻：回防狀態什麼時候結束
  scoutTick();          // 記住玩家往哪一側切
  trapTick();
  rotateOnPass();       // 球剛傳出去：協防之後照現在的位置重新分對位
  S.lowMan = pickLow(hh);   // 弱側低位：誰縮到禁區邊
  let assignment=hh && S.phase==='live' && helpWanted(hh)?helpAssignment(hh):null;
  if(!assignment && hh && S.phase==='live' && S.helpNeed)assignment=rimHelper(hh);   // 他正往籃框切、但還沒近到 helpAssignment 肯派人：本來就在籃下的人先擋到路上
  S.helpRot=[null,null];
  if(assignment)S.helpRot[1-hh.team]=assignment;
  bodyLang(dt); for (const p of players) asUser(p, () => think(p, dt, ch));
  spaceRebounds(players);
  for(const p of players)if(p.A){
    const A=p.A;
    const pose=A.body.P;
    if(A.contactPose?.buffer!==pose.buffer || A.contactPose.byteOffset!==pose.byteOffset)
      A.contactPose=pose.subarray(0,66);
    (A.beforeContact??=new Float32Array(66)).set(A.contactPose);
  }
  const posting=ball.holder;
  if(posting?.post && (S.phase==='live'||S.phase==='practice'))
    stagePost(posting,S.phase==='live'?guardOf(posting):null,dt);
  for (const p of players) {
    if (humans.length) asUser(p, () => { arms(p, dt); lookAt(p); emotes(p, dt); stepActor(p, dt); }); else { arms(p, dt); lookAt(p); emotes(p, dt); stepActor(p, dt); }
    // Keep the blend, never a marked opponent's gaze or hand targets.
    if(p.A.an.postPose)p.A.an.postPose=null;
  }
  if(!S.paused && !S.replay)sfx.courtFeet(players,dt,S.phase,camera,ball.pos,ctrl);
  // 卡位接觸
  for (const p of players) { const o = p.boxing; if (!o || airborne(p)) continue; const bx = basketX(o.team), dx = o.pos.x - p.pos.x, dz = o.pos.z - p.pos.z, d = hyp(dx, dz), behind = (o.pos.x - bx) ** 2 + o.pos.z ** 2 > (p.pos.x - bx) ** 2 + p.pos.z ** 2; if (d < 0.85 && behind && o.beatBoxT <= 0 && !airborne(o)) { o.boxedT = 0.25; o.slowT = Math.max(o.slowT, 0.12); if (d > 0.01) separateBody(o, dx / d * 0.4 * dt, dz / d * 0.4 * dt); if (Math.random() < dt * 0.9 * o.reb / Math.max(0.5, p.reb) * (o.role >= 3 ? 1.2 : 0.8) * (1 + (clubAI(o.team).glass || 0))) o.beatBoxT = 0.7; } }
  bodies(dt); // 身體碰撞、帶球撞人
  // A bump can still translate the passer and the held ball together.
  // Start flight at that final grip, before any of the free-ball steps.
  const passer=ball.holder;
  if(passer?.action==='pass'){
    const an=passer.A.an,stroke=an.ov?.stroke || an.act?.stroke;
    if(stroke?.pending)sendStroke(passer,stroke);
    else if(an.act?.deliver){
      const send=an.act.deliver;
      an.act.deliver=null;
      send();
    }
  }
  checkMoveCall(dt);
  for (const p of players) { p.screenHitT = (p.screenHitT || 0) - dt; if (!p.screening || S.phase !== 'live') continue; for (const q of opp(p)) if ((q.screenHitT || 0) <= 0 && q.slowT <= 0 && hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < 0.75) { q.slowT = 0.45; q.screenHitT = 1.5; } }
  for (const p of players) { const lx = HX + 1.7, lz = HZ + 1.35, x = clamp(p.pos.x, -lx, lx), z = clamp(p.pos.z, -lz, lz); if (x !== p.pos.x || z !== p.pos.z) shift(p, clamp(x - p.pos.x, -2.4 * dt, 2.4 * dt), clamp(z - p.pos.z, -2.4 * dt, 2.4 * dt)); if (ball.holder === p && S.phase === 'live' && !airborne(p) && !p.action && (!isUser(p) || p.moveOn > 0)) { const ox = Math.abs(p.pos.x) - (HX - 0.32), oz = Math.abs(p.pos.z) - (HZ - 0.32); if (ox > 0) shift(p, -Math.sign(p.pos.x) * Math.min(ox, 5 * dt), 0); if (oz > 0) shift(p, 0, -Math.sign(p.pos.z) * Math.min(oz, 5 * dt)); } }
  const h=ball.holder;
  if(h && S.phase==='live' && !airborne(h) && !(h.act && ['layup','dunk','hang'].includes(h.action)) &&
     (Math.abs(h.pos.x)>=HX-.90 || Math.abs(h.pos.z)>=HZ-.90)){
    const j=groundedOutside(h);
    if(j>=0){
      const P=h.A.body.P;
      outOfBounds(P[j],P[j+2],h.team);
    }
  }
}
function lookAt(p) { const A = p.A; const lq = p.pairing ? (p.pairing.p === p ? p.pairing.q : p.pairing.p) : p.lookQ ? p.lookQ.q : p.chat && ball.holder !== p ? p.chat.q : null; if (lq && lq.A && S.phase !== 'live') { A.look = headOf(lq, p.lookP || (p.lookP = V3())); return; }
  if(A.an.cutRead?.look.y && S.phase==='live' && ball.holder===A.an.cutRead.p){
    A.look=A.an.cutRead.look;
    return;
  }
  if(A.an.postPose && !p.passTo && !p.sh){
    A.look=A.an.postPose.look;
    return;
  }
  const reply=A.an.reaction?.exchange;
  const scorer=finishScorer();
  if(reply?.focus>.001){
    const target=p.lookP || (p.lookP=V3());
    headOf(reply.mate,target);
    const w=reply.focus,base=scorer ? basketX(scorer.team) : ball.pos.x;
    target.x=lerp(base,target.x,w);
    target.y=lerp(scorer?RIM_H:ball.pos.y,target.y,w);
    target.z=lerp(scorer?0:ball.pos.z,target.z,w);
    A.look=target;
    return;
  }
  if(scorer){
    const see=p!==scorer && p.team===scorer.team && S.goal.age>.08+(A.an.reaction?.notice ?? .1);
    const target=p.lookP || (p.lookP=V3());
    A.look=see ? headOf(scorer,target) : target.set(basketX(scorer.team),RIM_H,0);
    return;
  }
  let t = ball.pos; if (ball.holder === p) { if(p.passTo && p.passKind==='lookaway')t=p.passDecoy; else if (p.passTo) t = V3(p.passTo.pos.x, 1.5, p.passTo.pos.z); else if (p.sh || p.shotKind && ['shoot', 'layup', 'dunk', 'ftshoot', 'fake'].includes(p.action) || S.phase === 'ft') t = V3(basketX(p.team), RIM_H + 0.1, 0); else t = V3(basketX(p.team) * 0.92 + p.pos.x * 0.08, 1.9, p.pos.z * 0.3); } else if (ball.state === 'shot' && ball.shot && ball.shot.shooter === p) t = V3(basketX(p.team), RIM_H, 0); A.look = t; }
function emotes(p, dt) { if(p.pairing)return; const e = p.emo; if (!e) return;
  if((e.kind==='sig'||e.kind==='fist'||e.kind==='clap') &&
     (S.phase==='live'||ball.holder===p||e.t>.95)){p.emo=null;return;}
  e.t += dt; if (e.t < 0 || p.A.an.ov || p.action || !p.A) return; p.emo = null; if ((e.kind === 'sig' || e.kind === 'fist' && p.celebT>0) && sigCeleb(p)) return; const n = EMO[e.kind === 'sig' ? 'fist' : e.kind] && pick(EMO[e.kind === 'sig' ? 'fist' : e.kind]); if (n && db.by[n[0]]) p.A.an.overlay(n[0], { from: n[1] || 0, to: n[2], rate: n[3] || 1, inT: 0.18, outT: 0.3, bones: 13 }); }
// 每位球員自己的招牌慶祝：上半身動作＋手指（'fist>point@30'＝第 30 格從握拳換成食指）
// 手指：'fist>point@30>open@44'＝第 30 格換成食指、第 44 格張開；左右手各一串
const handSeq = h => h.split('>').map((x, i) => { const [a, t] = x.split('@'); return [a, i ? +t : 0]; }), SK_ = { L: [6, 7, 8, 9], R: [10, 11, 12, 13] };
function gesture(p, n, o = {}) {
  const c = db.by[n]; if (!c || !p.A) return false; const J = c.j || {}, H = (J.h || ['relax', 'relax']).map(handSeq), mir = o.mir ?? !!p.lefty, sk = J.sk && SK_[mir ? (J.sk === 'L' ? 'R' : 'L') : J.sk], an = p.A.an, O = an.overlay(n, { gs: true, variant:o.variant, from: 0, to: c.l - 1, mir, inT: o.inT || 0.2, outT: o.outT || 0.32, bones: 13, skip: sk, arms: o.arms, rate: o.rate || 1, max: o.max ?? 1, end: () => { p.A.hands = null; p.cel = null; p.A.hd = null; p.A.lkw = 1; o.end && o.end(); } });
  if (J.lp) { O.lp = [c.s + J.lp[0], c.s + J.lp[1]]; O.hold = o.hold || 0; } p.cel = { O, H, mir, J, s: c.s }; return true;
}
function sigCeleb(p,variant=nextCelebration(p,true),rate=1) {
  // Retain the underlying stride. An active catch or carry owns both hands.
  if(p.A.bl.on || p.action || !p.A.body.c.build?.parts)return false;
  return gesture(p,variant.clip,{variant,rate,mir:false,inT:.21,outT:.28});
}
function celebHands(p) {   // 每格更新手指、頭的動作
  const C = p.cel, an = p.A.an, O = C.full ? an.act : an.ov; if (O !== C.O) { p.cel = null; p.A.hands = null; p.A.hd = null; p.A.lkw = 1; return; } const f = (C.full ? an.f : O.f) - C.s, q = i => { let v = 'relax'; for (const [a, t] of C.H[i]) if (f >= t) v = a; return v === 'relax' ? null : v; }, l = q(0), r = q(1), J = C.J || {}; p.A.hands = C.mir ? [r, l] : [l, r];
  if(O.variant){
    const phase=f/(O.c.l-1);
    p.A.hands=[signAt(O.variant,phase,0),signAt(O.variant,phase,1)];
  }
  const w = C.full ? 1 : O.w; p.A.lkw = J.lk == null ? 1 : lerp(1, J.lk, w); const K = J.hd; if (!K) { p.A.hd = null; return; } let i = 0; while (i < K.length - 2 && K[i + 1][0] <= f) i++; const a = K[i], b = K[i + 1], u = clamp((f - a[0]) / Math.max(1, b[0] - a[0]), 0, 1), e = u * u * (3 - 2 * u) * D2R, g = (1 - u * u * (3 - 2 * u)) * D2R, m = C.mir ? -1 : 1; p.A.hd = [(a[1] * g + b[1] * e) * w, (a[2] * g + b[2] * e) * w * m, (a[3] * g + b[3] * e) * w * m];
}
const EMO = { fist: [['eChest', 14, 76, 1.05], ['cFist', 12, 74, 1.1]], clap: [['sitClap', 0, 74, 1.1], ['eFive', 6, 60, 1.05]], point: [['eRun3', 58, 112, 1]], three: [['eThree', 2, 64, 1]], arms: [['cheer1', 12, 46, 1], ['cheer2', 0, 62, 1.1]], shrug: [['eRef', 22, 86, 1.05]], head: [['eMad', 5, 60, 1.05]] };

import {signalOptions,chooseSignal,mirrorSignal} from './live-signals.js';
import {habit} from './match-feel.js';
// ================= 肢體語言 =================
// 死球、走回去、等罰球、暫停…的時候，每個人看狀況做不同的小動作：抱怨、認錯、打氣、叫戰術、擦汗、伸展…
// 同一時間場上不會有兩個人做一樣的；每個人有自己的個性和習慣。動作以真人捕捉為主（mo/real.py），籃球特有的手勢另外編（mo/gest.py）
const BLQ = { hist: [], pairs: [], ph: '' }, WL = s => s.trim().split(/\s+/).map(x => { const [n, w] = x.split(':'); return [n, +(w || 1)]; });
const BLG = {
  foulBy: WL('aWide:2 aPoint aSelf:2 aOpen:2 aOpen2 aSky aThrow aBig aFinger aHands:2 aInsist aBoth aEars gMe:2 gClean:3 gNo:2 gReplay gBeg gMadClap gDrop:2 gHead gPalm gRaise:2 gMyBad:2 eShrug:2 eShrug2:2'),   // 被吹犯規
  foulOn: WL('gAnd1:2 gPump:2 gClap gPump2 gClap2 gThumb hWipe hShorts gKong hHips aOpen'),                       // 被犯規的人
  viol: WL('gHead:2 gPalm:2 gDang:2 gDrop:2 eUpset wFace:2 eShrug gMyBad:2 fStomp wHead gMadClap wDrop gRaise'),   // 自己失誤
  cheer: WL('gClap:3 gClap2:2 gThumb gFistB gPass dUp gPump gCalm'),                                              // 幫隊友打氣
  big: WL('gThree2 gSleep gSmall gYap gBrush gMoney gBye gHouse gKong gAnd1 gPump gPump2 dRaise'),               // 得意
  beat: WL('gDrop:2 gMadClap wDrop:2 gPalm aChop gTellD:2 gClap:2 wShrug aThrow wFace gCalm wOut aOut'),        // 被對手得分
  idle: WL('iLook iFar iHipOne iWatch iShift iHipB iHips iWrist iSway iTeen iKnee iRestless iStill iClasp iTall hSweat hBrow hShorts hHem hAir hTuck hWrist hSleeve:.4 hHair:.6 hNose hChin hNape hShoulder hShake hWipe hHips hHip1 hBack hCollar hWaist hFront hBoard hScratch oHair:.4 oBand:.4 oFace fSole:.8 fAnkle'),
  warm: WL('sSwing sLean sKick sLegOut sArms sTwist sCirc sNeck sSide sHipT hCross hShoulder hShake fQuad fLunge fHug fFeet fSole:2 fLace fAnkle sElbow'),   // 熱身
  tired: WL('fKnees:3 fKnee1:2 fBend:2 hBehind:2 hHips:2 hBrow fSquat hAir hSweat oFace'),
  walk: WL('hHips:2 hHip1 hBack:.7 hCollar hFront hNape hScratch hSleeve:.4 hHem gCalm gThumb hSweat hBrow hShorts hAir hTuck hWrist hHair:.6 hNose hWipe hShake hBehind hWaist hNape wHead wFace wChest wClasp gClap'),
  talk: WL('tTell:2 tSpread tFlow tHigh tSide tSmall tLeft aOpen aOpen2 aChop aChop2 aOut aHands aClap1 wPalm wUp wOut wLeft wTwo wTalk wBack gSpot gRotate gWhisper'),
  hear: WL('hHips hHip1 hChin:2 hFront hBack hWaist iStill iSway iClasp eShrug2 hNape'),
  play: WL('kOne kTwo kFive kFist kMotion:2 kIso kDown gTapHead gSpot'),                                          // 控球的人用空著的那隻手叫戰術
  win: WL('eJoy:2 eJoy2:2 eHappy gPump2 dUp eFlexR eFlexL eCrab gThree2 eLaugh eBelly2 dRaise gKong dWide gClap2'),
  lose: WL('eSad eWeep eCry eUpset fSquat:2 fKnees:2 gHead:2 hBehind:2 hHips wFace fKnee1 hCollar iClasp'),
  ftDone: WL('gPump hWipe hShoulder hShake hBrow gRaise hSweat'), ftMiss: WL('gPalm gDang wFace hHips gDrop eShrug2 hNape'),
};
const TB = { hot: /^(aWide|aPoint|aBig|aSky|aThrow|aFinger|gMadClap|gClean|gDang|gKong|gAnd1|eFlex|eCrab|fStomp|gHouse|iHipB|gBack)/, joker: /^(eShrug|gMe|eLaugh|eBelly|gYap|gSmall|gSleep|gBeg|gBye|gMoney|gWhisper|tFlow|hScratch|iKnee)/, cool: /^(gRaise|eShrug2|gDrop|oHair|hHair|hWaist|hHip1|gBrush|hBack|iHipOne|hChin)/, heart: /^(gMyBad|gClap|gPalm|aHands|eHappy|eCry|dUp|hCollar|iClasp|gFistB|gThumb)/, iron: /^(gRaise|gMyBad|gNo|iStill|iTall|hBack|hHips|gPump|hChin|gCalm|aChop|fKnee1)/, young: /^(gHead|aSelf|iRestless|iTeen|hNose|hScratch|gThumb|eJoy|sTwist|fFeet|wHead|hHem)/ };
const HAB = { 3: 'hWaist hHip1 hNose iHipOne', 11: 'hBehind hAir gWhisper hScratch', 7: 'oBand hShake fFeet hBehind', 23: 'hWrist hBrow iHipB hTuck', 34: 'iShift hHips hWipe fKnee1', 0: 'hHem hShoulder iRestless fSole', 8: 'oHair hChin hBack iTall', 15: 'hCollar hHair iClasp hFront', 20: 'hShorts hNape iStill hCross', 42: 'hHair hSweat iTeen hAir', 101: 'hHip1 oHair hNose iKnee', 105: 'hSleeve hBack iTall hWipe', 109: 'hShake hBrow fFeet hShorts', 121: 'hBack hChin iStill hFront', 133: 'oBand2 hHips fSquat hTuck', 102: 'oHair iRestless hScratch sTwist', 110: 'hSleeve hWaist iTeen hAir', 114: 'hHair hCollar iSway hShoulder', 125: 'hHem fQuad iRestless hCross', 150: 'hNape hBrow fKnees iShift',
  204: 'hFront hChin iClasp gWhisper', 230: 'hAir oHair hCollar iHipOne', 206: 'hWrist hTuck iStill hSleeve', 212: 'hNape hScratch hShorts iShift', 255: 'iTall hNose iSway hBack', 213: 'hShake fFeet iRestless sTwist', 217: 'hBrow hShorts iStill hWaist', 224: 'oBand hShoulder iTeen fSole', 231: 'iHipB hHips fQuad hWipe', 244: 'hHem hHair hCross fSquat',
  302: 'hChin iStill hWrist hFront', 322: 'hShake iRestless hSweat hHips', 316: 'iHipB hTuck hBehind iStill', 332: 'hNape iClasp hWipe iSway', 345: 'iTall iStill hCross hFront', 301: 'fFeet hScratch gWhisper iRestless', 319: 'hBack iHipOne hBehind hWaist', 327: 'fSquat hSleeve hShoulder hBrow', 335: 'hNose hAir gWhisper hShorts', 352: 'hHem fKnees hHips hTuck',
  412: 'hSleeve iClasp hWrist hTuck', 477: 'hHair hHip1 oHair iHipOne', 433: 'gWhisper hSweat hShake iSway', 440: 'hBehind hChin iStill hBack', 499: 'hFront iTall hCross iStill', 403: 'hScratch fFeet hNose iKnee', 428: 'hBrow hChin hCollar iTeen', 421: 'fQuad hShorts iRestless hWipe', 441: 'hWipe hNape iHipB fSquat', 466: 'hHips hBack iSway hSweat',
  505: 'hHips hAir iHipOne hShoulder', 511: 'hNape hWaist iShift hHair', 525: 'hWrist fSole hShoulder iStill', 544: 'iHipB hCollar hWipe hShake', 588: 'hHem hScratch iClasp hNose', 507: 'fFeet sTwist hShake iRestless', 520: 'iSway hAir oHair hShoulder', 529: 'hBrow hBack iTall hHips', 536: 'hTuck iShift hHem fKnees', 554: 'oBand hCross fSquat iHipB' };
for (const k in HAB) HAB[k] = HAB[k].split(' ');
const LEGS = /^[sf]/;   // 要用到腳的動作：走路時不能疊
// 全身動作（站著等、伸展、大笑…）：播整段，要走動就提早結束
function playFull(p, n, o = {}) {
  const c = db.by[n]; if (!c || !p.A || (p.team >= 0 && p.onCourt && !canAct(p))) return false; const J = c.j || {}, A = p.A, mir = o.mir ?? !!p.lefty, H = (J.h || ['relax', 'relax']).map(handSeq), T = act(p, 'gest', n, { from: 1, rate: o.rate || 1, mir, gain: 1.2, tgt: o.yaw == null ? null : { yaw: o.yaw }, key: o.yaw == null ? null : c.s + Math.min(c.l - 5, 26), end: () => { A.hands = null; A.hd = null; A.lkw = 1; p.cel = null; } });
  A.an.hl = 0.16; if (J.lp) { T.lp = [c.s + J.lp[0], c.s + J.lp[1]]; T.hold2 = o.hold || 0; } p.cel = { O: T, H, mir, J, s: c.s, full: 1 }; return true;
}
const blLen = c => { const L = c.j && c.j.lp; return (L ? c.l - (L[1] - L[0]) : c.l) / 30; }, blBusy = p => !p.A || !!p.action || !!p.A.an.ov || p.fallen || p.pairing;
function blPick(p, L, o = {}) {
  const me = p.blh || (p.blh = []), T = TB[p.fc ? p.fc[0] : 'cool'], H = HAB[p.uid] || [], C = []; let tot = 0;
  for (const [n, w0] of L) { const c = db.by[n]; if (!c || me.includes(n) || (o.move && LEGS.test(n))) continue; const J = c.j || {}; if (o.T && blLen(c) > o.T + 0.6 && !(J.full && o.T > 1.6)) continue; let w = w0; if (BLQ.hist.includes(n)) w *= 0.05; if (T && T.test(n)) w *= 2.4; if (H.includes(n)) w *= 3.2; C.push([n, w]); tot += w; }
  let r = Math.random() * tot; for (const [n, w] of C) if ((r -= w) <= 0) return n; return C.length ? C[0][0] : null;
}
function blDo(p, n, o = {}) {
  const c = db.by[n]; if (!c || blBusy(p)) return false; const J = c.j || {}, full = !!J.full && !o.move && speedOf(p) < 0.6 && !(isUser(p) && inp.mag > 0.12), mir = o.mir ?? (/^[gk]/.test(n) ? !!p.lefty : Math.random() < 0.5); if (!full && LEGS.test(n)) return false;
  const ok = full ? playFull(p, n, { mir, yaw: o.yaw, hold: J.lp ? o.hold ?? rand(0.6, 2.8) : 0, rate: rand(0.95, 1.06) }) : gesture(p, n, { mir, hold: J.lp ? o.hold ?? rand(0.3, 1.8) : 0, rate: rand(0.95, 1.08), arms: o.arms }); if (!ok) return false;
  const feel=p.A.an.reaction?.feel;
  if(feel && (/^h/.test(n) || n==='fLace' || n==='fSole' || n==='gDrop')){
    feel.lastHabit=n;feel.habits++;
    feel.rest=blLen(c)+2.35+(feel.id*7%9)*.22;
  }
  blh0(p);
  BLQ.hist.push(n); if (BLQ.hist.length > 22) BLQ.hist.shift(); p.blh.push(n); if (p.blh.length > 7) p.blh.shift(); p.blOn = { n, full, O: full ? p.A.an.act : p.A.an.ov, k: o.k, keep: o.keep }; if (J.fx && !o.nof) emo(p, pick(J.fx), Math.min(2.8, c.l / 30), 2, 0.05); return true;
}
const blSoon = (p, L, wait, o = {}) => { if (p && p.A) (p.blq = p.blq || []).push({ L, wait, o, ph: S.phase }); };
// 這個人還可以閒多久（秒）；0＝該動了
function blFree(p) {
  // The designated retriever needs both hands for the loose ball.
  // A full-body gesture also blocks the last step into the lane.
  if(S.rb?.ft && (S.rb.f===p || ball.holder===p))return 0;
  if(S.phase==='ft'){
    if(ball.holder===p)return 0;
    if(p.ftSpot && p!==S.ft?.shooter &&
       (hyp(p.pos.x-p.ftSpot.x,p.pos.z-p.ftSpot.z)>.375 ||
        Math.abs(p.ftSpot.x)>FT_X && Math.abs(p.pos.z)<KEY_HALF+.165))return 0;
  }
  const ph = S.phase; if (ph === 'over') return 9; if (ph === 'tipoff') return p.idx === 4 || S.tip && S.tip.tossed ? 0 : 1.7 - S.timer;
  if (ph === 'dead') return S.runClock || S.next && S.next.live ? 0 : S.timer + (S.next && S.next.ft ? 1.6 : 0.8);
  if (ph === 'ft' && S.ft) { const f = S.ft; if (f.shooter === p) return f.stage === 'between' && f.t < 0.6 ? 1.6 : 0; if (f.stage === 'flight') return 0; if (p.ftSpot && hyp(p.pos.x - p.ftSpot.x, p.pos.z - p.ftSpot.z) > 0.6) return 0; return f.stage === 'aim' && Math.abs(p.ftSpot ? p.ftSpot.z : 0) < 3.4 && f.k >= f.n - 1 && !f.keep ? (f.t < 0.8 ? 1.4 : 0) : 3.2; }
  if (ph === 'inbound' && S.ib && p !== S.ib.thrower && p !== S.ib.receiver) return S.ib.step === 'passed' ? 0 : S.runClock ? 0 : 1.3; return 0;
}
function langEvent(k, p, o = {}) {
  if (S.mode === 'practice' || S.mode === 'tutorial' || !players.length) return; const near = (q, L, d) => L.filter(r => r !== q && r.A && hyp(r.pos.x - q.pos.x, r.pos.z - q.pos.z) < d).sort((a, b) => hyp(a.pos.x - q.pos.x, a.pos.z - q.pos.z) - hyp(b.pos.x - q.pos.x, b.pos.z - q.pos.z));
  // A short, directed reply, with priority over generic gestures.
  // On a live turnover this only queues a cue for the next safe pause.
  if(p && (k==='viol'||k==='steal' && o.on)){
    const lost=k==='viol'?p:o.on;
    const mate=near(lost,teams[lost.team],7)[0];
    if(mate){
      lost.A.an.reaction.feel.apology=mate;
      lost.A.an.reaction.feel.apologyLife=k==='viol'?2.4:5;
    }
  }
  if(k==='score' && p){
    const mate=o.asst || near(p,teams[p.team],2.2)[0];
    if(mate && mate!==p && mate.A){
      const dist=hyp(p.pos.x-mate.pos.x,p.pos.z-mate.pos.z);
      if(o.asst && dist<9 && !o.exchange){
        p.lookQ={q:mate,t:.9};
        mate.lookQ={q:p,t:.78};
        blSoon(p,WL('gPass'),.16,{move:1,any:1,to:mate});
      }
      if(o.big && dist<1.7){
        const feel=p.A.an.reaction.feel;
        const bump=dist<1.14 && (feel.pairCount%2===0 || feel.run>=2);
        blPair(p,mate,bump?'chestBump':'pFive',.12);
      }
    }
  }
  if(k==='end'){
    const winners=teams[o.win];
    let a,b,d=4.2;
    for(let i=0;i<winners.length;i++)for(let j=0;j<i;j++){
      const u=winners[i],v=winners[j];
      if(!u?.A || !v?.A || u.fallen || v.fallen)continue;
      const gap=hyp(u.pos.x-v.pos.x,u.pos.z-v.pos.z);
      if(gap<d){a=u;b=v;d=gap}
    }
    if(a)blPair(a,b,'chestBump',.18);
  }
  if (k === 'foul') { blSoon(p, BLG.foulBy, rand(0.25, 0.5), { ref: 1 }); if (o.on) { blSoon(o.on, BLG.foulOn, rand(0.8, 1.2)); const m = near(o.on, teams[o.on.team], 6); if (o.ft && m[0] && Math.random() < 0.8) blPair(o.on, m[0], pick(['pFive', 'pFive2', 'pSlap', 'pPat', 'pShake']), 0.9); if (m[1]) blSoon(m[1], BLG.cheer, rand(0.5, 1)); } const d = near(p, teams[p.team], 7); if (d[0]) blSoon(d[0], Math.random() < 0.5 ? BLG.beat : BLG.cheer, rand(0.7, 1.4)); }
  else if (k === 'viol' && p) { blSoon(p, BLG.viol, rand(0.25, 0.45)); const m = near(p, teams[p.team], 9); if (m[0]) blSoon(m[0], BLG.cheer, rand(0.6, 1.2)); const q = near(p, teams[1 - p.team], 9); if (q[0]) blSoon(q[0], BLG.cheer, rand(0.3, 0.8)); if (q[1] && Math.random() < 0.5) blSoon(q[1], BLG.big, rand(0.5, 1)); }
  else if (k === 'score') { const T = o.team; if (p && !o.big && Math.random() < 0.55) blSoon(p, o.three ? WL('gThree2:3 gPump gSleep gBrush') : o.asst ? WL('gPass:5 gThumb gPump') : BLG.big, 0.6, { move: 1, any: 1 }); const m = p ? near(p, teams[T], 8) : []; if (m[0]) blSoon(m[0], BLG.cheer, rand(0.4, 0.9), { move: 1, any: 1 }); if (m[1] && Math.random() < 0.5) blSoon(m[1], BLG.cheer, rand(0.6, 1.2), { move: 1, any: 1 }); const g = p ? near(p, teams[1 - T], 5) : []; if (g[0] && Math.random() < 0.75) blSoon(g[0], BLG.beat, rand(0.3, 0.7), { move: 1, any: 1 }); if (g[1] && Math.random() < 0.3) blSoon(g[1], BLG.beat, rand(0.6, 1.1), { move: 1, any: 1 }); }
  else if (k === 'miss') { if (p && nearestOpp(p)[1] > 1.6 && Math.random() < 0.3) blSoon(p, WL('gPalm gDang gHead wDrop gMadClap'), 0.35, { move: 1, any: 1, far: 1 }); }
  else if (k === 'block') { if (Math.random() < 0.6) blSoon(p, WL('gKong gPump gHouse gNo gSmall gYap'), 0.95, { move: 1, any: 1, far: 1 }); }
  else if (k === 'ft') { const f = S.ft; if (f && f.k < f.n - 1 || f && f.keep) { const m = near(p, teams[p.team].filter(q => q.ftSpot), 7); if (m[0] && Math.random() < 0.75) blPair(p, m[0], pick(['pFive', 'pSlap', 'pFive2']), 0.35); else blSoon(p, o.made ? BLG.ftDone : BLG.ftMiss, 0.35); } }
  else if (k === 'end') for (const t of [0, 1]) for (const q of teams[t]) blSoon(q, t === o.win ? BLG.win : BLG.lose, rand(0.1, 1.6));
}
// 兩個人面對面：擊掌、拍肩、握手；q 走到 p 面前，手碰到的那一刻兩邊對齊
function blPair(p,q,clip,wait=0){
  const bump=clip==='chestBump';
  if(!p.A || !q.A || p===q || p.team!==q.team || p.pairing || q.pairing ||
    !bump && !db.by[clip] || isUser(q) && inp.mag>.2 || BLQ.pairs.length>2)return;
  if(BLQ.pairs.some(g=>g.p===p||g.q===p||g.p===q||g.q===q))return;
  BLQ.pairs.push({p,q,clip,wait,t:0,st:0,bump,pulse:0});
}
function bumpPose(g,dt){
  const t=g.t2+=dt;
  // Both partners load the knees first. Leave body and cloth separation
  // to the normal solver, including a third player entering the space.
  const load=smooth(0,.15,t)*(1-smooth(.15,.33,t));
  const contact=smooth(.16,.36,t)*(1-smooth(.37,.57,t));
  const land=smooth(.4,.56,t)*(1-smooth(.57,.81,t));
  g.pulse=contact-.67*load-.58*land;
  // Estimate the remaining reach while both feet are still planted.
  // Freeze the bend at lift-off so the collision response cannot feed
  // back into the shoulders and cause a second bob at contact.
  if(t<=.18){
    const a=g.p.A.body.P,b=g.q.A.body.P,i=BN.UpperChest*3;
    const gap=hyp(a[i]-b[i],a[i+2]-b[i+2]);
    g.lean=clamp((gap-.244)/.61,.39,.74);
  }
  if(t>=.30 && t<.48 && !g.snd){
    const a=g.p.A.body.P,b=g.q.A.body.P,i=BN.UpperChest*3;
    if(hyp(a[i]-b[i],a[i+2]-b[i+2])<.209*(g.p.scale+g.q.scale)){g.snd=true;sfx.bump?.(.32)}
  }
  if(t>=.83)pairEnd(g);
}
const pairEnd = g => { for (const a of [g.p, g.q]) { if (a.pairing === g) a.pairing = null; a.pairR = null; } g.done = true; };
function updatePairs(dt) {
  if(!BLQ.pairs.length)return;
  for (const g of BLQ.pairs) {
    const {p,q}=g;
    const unsafe=a=>a.fallen || !a.onCourt || a.hidden || a.dunk || a.unhook ||
      a.A.rim || a.A.bl.on || ball.holder===a || ball.pass?.to===a && ball.state==='pass' ||
      isUser(a) && (inp.mag>.12 || inp.b1Down || inp.b4Down);
    if(unsafe(p)||unsafe(q)){pairEnd(g);continue}
    if (g.wait > 0) { g.wait -= dt; if (g.wait > 0) continue; } if (g.st === 0) { if (blFree(p) <= 0.3 && !(S.phase==='dead' && S.timer>1.12) && !(S.phase === 'ft' && S.ft.shooter === p) || p.action && p.action !== 'gest' || q.action && q.action !== 'gest' || p.fallen || q.fallen) { g.done = true; continue; } g.st = 1; p.pairing = q.pairing = g; for (const a of [p, q]) { if (a.action === 'gest') a.A.an.endAct(); if (a.A.an.ov) a.A.an.ov.out = true; } }
    g.t += dt; const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, d = hyp(dx, dz) || 1, D = g.bump ? .344*(p.scale+q.scale) : g.clip === 'pPat' ? .358*(p.scale+q.scale) : 1.02, stop = S.phase === 'live' || S.phase === 'inbound' || S.phase === 'replay' || S.phase === 'timeout' || S.phase === 'break' || S.phase === 'ft' && (S.ft.stage === 'aim' && S.ft.shooter === p && S.ft.t > 0.5 || S.ft.stage === 'flight'); if (stop || g.t > 4 || g.st === 1 && g.t > 2.4) { pairEnd(g); continue; }
    g.space=D;
    if(g.bump && g.st===2){bumpPose(g,dt);continue}
    if (g.st === 1) { if (d < D + (g.bump?.085:.21) && Math.abs(wrap(dirTo(p, q.pos.x, q.pos.z) - p.facing)) < 0.7 && Math.abs(wrap(dirTo(q, p.pos.x, p.pos.z) - q.facing)) < 0.7) { g.st = 2; g.t2 = 0;
      for(const a of [p,q]){
        a.emo=null;
        const r=a.A.an.reaction;
        r.feel.pairCount++;
        r.react(g.bump?.95:.56,.23,0,1.04,a===p?q:p);
      }
      if(g.bump){
        emo(p,'joy',1.15,3);emo(q,'grin',1.15,3);
        continue;
      }
      const c = db.by[g.clip], hit = c.i.hit, one = g.clip === 'pPat', f0 = Math.max(0, hit - 13); for (const a of one ? [q] : [p, q]) { if (a.A.an.ov) a.A.an.absorb(); gesture(a, g.clip, { mir: false, inT: 0.16 }); a.A.an.ov.f = c.s + f0; if (c.j.fx) emo(a, pick(c.j.fx), 1.6, 3); } g.hit = (hit - f0) / 30; if (one) { blh0(p); gesture(p, 'hFront', { hold: 0.6 }); emo(p, pick(['soft', 'nod', 'smile']), 1.6, 3); } } }
    else { g.t2 += dt; const e = g.t2 - g.hit, w = smooth(-0.24, -0.03, e) * (1 - smooth(g.clip === 'pPat' ? 0.9 : g.clip.startsWith('pShake') ? 0.8 : 0.05, g.clip === 'pPat' ? 1.2 : g.clip.startsWith('pShake') ? 1.05 : 0.24, e)), ux = dx / d, uz = dz / d, PU = BN.UpperChest * 3, hy = (p.A.body.P[PU + 1] + q.A.body.P[PU + 1]) / 2 + (g.clip === 'pFive' || g.clip === 'pFive2' ? 0.24 : -0.24), mx = (p.pos.x + q.pos.x) / 2, mz = (p.pos.z + q.pos.z) / 2;
      if(g.clip==='pPat'){
        // Tap twice, then retract the hand out to the side of the
        // ribs before yielding to the walking clip. Directly fading
        // from the far shoulder can pull the thumb through the jersey.
        const P=p.A.body.P,Q=q.A.body.P,i=BN.LArm*3,j=BN.RArm*3;
        const back=smooth(.55,1.04,e);
        const lift=.046*Math.sin(Math.min(1,Math.max(0,e/.52))*Math.PI*2)**2;
        const x=Q[j]+(.156*uz-.17*ux)*q.scale;
        const z=Q[j]-(.156*ux+.17*uz)*q.scale;
        q.pairR={x:lerp(P[i],x,back),y:lerp(P[i+1]+.075+lift,Q[j+1]-.29*q.scale,back),
          z:lerp(P[i+2],z,back),w,hl:.037,n:[-back*uz,back-1,back*ux]};
      } else { p.pairR = { x: mx - ux * 0.012, y: hy, z: mz - uz * 0.012, w, hl: 0.015, n: [ux, 0, uz] }; q.pairR = { x: mx + ux * 0.012, y: hy, z: mz + uz * 0.012, w, hl: 0.015, n: [-ux, 0, -uz] }; }
      // Follow the palm from wrist to middle finger. In a shoulder
      // pat the fingertips can land while the wrist is still clear.
      const pat=g.clip==='pPat';
      if(!g.snd && e>-.05 && e<(pat?.58:.18)){
        const P=p.A.body.P,Q=q.A.body.P;
        const gap=pat?segGap(P,BN.LShoulder,BN.LArm,Q,BN.RHand,39):
          segGap(P,BN.RHand,39,Q,BN.RHand,39);
        const threshold=pat?.135*p.A.k+.048*q.A.k:.062*(p.A.k+q.A.k);
        if(gap<threshold){g.snd=true;sfx.slap?.()}
      }
      if (e > (g.clip === 'pPat' ? 1.5 : g.clip.startsWith('pShake') ? 1.3 : 0.6)) pairEnd(g); }
  } BLQ.pairs = BLQ.pairs.filter(g => !g.done);
}
const blh0 = p => p.blh || (p.blh = []);
// 兩個隊友聊天：一個比手勢講、一個聽，講完換人
function blTalk(p, dt) {
  const q = teams[p.team].filter(r => r !== p && !blBusy(r) && !r.chat && blFree(r) > 1.2 && speedOf(r) < 0.5).map(r => [hyp(r.pos.x - p.pos.x, r.pos.z - p.pos.z), r]).filter(x => x[0] < 3.6).sort((a, b) => a[0] - b[0])[0]; if (!q) return false; const r = q[1]; p.chat = { q: r, t: rand(2.6, 5) }; r.chat = { q: p, t: p.chat.t }; if (!blDo(p, blPick(p, BLG.talk, { T: 3.5 }))) { p.chat = r.chat = null; return false; } blDo(r, blPick(r, BLG.hear, { T: 4 }), { nof: 1 }); r.blT = rand(1.8, 2.6); return true;
}
function bodyLang(dt) {
  const ph = S.phase; updatePairs(dt); if (ph !== BLQ.ph) { BLQ.ph = ph; for (const p of players) { p.blT = ph === 'inbound' ? Math.max(p.blT || 0, rand(0.4, 6)) : ph === 'dead' ? rand(0.3, 3.2) : rand(0.2, 2); if (ph === 'live') p.chat = null; } }
  for (const p of players) {
    if (!p.A) continue; const an = p.A.an, on = p.blOn, u = isUser(p), free = blFree(p);
    // Yield the arms before a catch, switch of possession or player takeover.
    if(on?.signal&&an.ov===on.O&&(ph!=='live'||u||ball.holder!==on.signal||
       on.signal.passTo||p.action||p.oop||p.cutting>0||p.closeT>0))an.ov.out=true;
    if (on) { const cur = on.full ? an.act : an.ov; if (cur !== on.O) p.blOn = null; else if (on.full) { const go = ph === 'live' || ph === 'inbound' && (S.ib && (p === S.ib.thrower || p === S.ib.receiver) || S.ib && S.ib.step === 'passed') || free <= 0 || u && inp.mag > 0.12 || p.pairing || p.ftSpot && hyp(p.pos.x - p.ftSpot.x, p.pos.z - p.ftSpot.z) > 1.1; if (go) { an.hl = 0.12; an.endAct(); p.blOn = null; } } else if (!on.k && (ball.holder === p || ball.state === 'pass' && ball.pass && ball.pass.to === p || p.guard && ph === 'live' && hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) < 4 || ball.state === 'loose' && hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) < 3.5 || p.boxing || p.screening)) an.ov.out = true; else if (on.k && (ball.holder !== p || !p.drib || p.action || p.mv || nearestOpp(p)[1] < 1.5)) an.ov.out = true; }
    if(an.reaction?.exchange)exchangeStep(p,S,ball,dt,u && (inp.mag>.1 || inp.b1Down || inp.b2Down || inp.b4Down));
    if(responseStep(p,dt,free))continue;
    const feel=an.reaction?.feel;
    if(feel?.apology){
      const mate=feel.apology;
      if((feel.apologyLife-=dt)<=0 || !mate.onCourt || mate.hidden)feel.apology=null;
      else if(ph==='dead' && S.timer>.48 && !blBusy(p) && !p.A.bl.on){
        feel.apology=null;
        p.lookQ={q:mate,t:1.23};
        blDo(p,feel.id%2?'gMyBad':'eShrug2',{move:1});
        blSoon(mate,WL('gThumb gClap gCalm'),.21,{any:1,move:1,to:p});
      }
    }
    if (p.chat) { p.chat.t -= dt; if (p.chat.t <= 0 || free <= 0 || p.chat.q.chat === null) p.chat = null; }
    if (p.blq && p.blq.length) { for (let i = p.blq.length - 1; i >= 0; i--) { const e = p.blq[i]; if ((e.wait -= dt) > 0) continue; if (p.action === 'gest' && !p.pairing) an.endAct(); if (blBusy(p) && e.wait > -0.9) continue; p.blq.splice(i, 1); if (blBusy(p) || ball.holder === p && ph === 'live') continue; if (e.o.far && ph === 'live' && hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) < 3.5) continue; const T = e.o.any ? 3 : Math.max(0, free); if (T <= 0.4) continue; const n = blPick(p, e.L, { T: Math.max(1.8, T), move: e.o.move || speedOf(p) > 0.7 }); let rf = null; if (e.o.ref) for (const q of refs) if (q.A && !q.hidden && (!rf || hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < hyp(rf.pos.x - p.pos.x, rf.pos.z - p.pos.z))) rf = q; if(e.o.to && (ph==='live' || !e.o.to.onCourt || ball.holder===p || p.pairing || p.A.bl.on))continue; if (n && blDo(p, n, { move: e.o.move, yaw: rf ? dirTo(p, rf.pos.x, rf.pos.z) : null })) { if(e.o.to)p.lookQ={q:e.o.to,t:1.25,point:n==='gPass'}; if (rf) { p.lookQ = { q: rf, t: 2.4 }; rf.argue = { q: p, t: 3, w: rand(0.5, 1) }; } p.blT = rand(1.4, 3); } } }
    if (p.lookQ && ((p.lookQ.t -= dt) <= 0 || ph === 'live')) p.lookQ = null;
    if (ph === 'live') { livePlayer(p, dt); continue; } p.blT = (p.blT ?? rand(0.3, 2)) - dt; if (p.blT > 0 || free <= 0.5 || blBusy(p) || (p.blq && p.blq.length) || u && inp.mag > 0.12) continue; if (ball.holder === p) { p.blT = 1; continue; }
    const mv_ = speedOf(p) > 0.7; p.blT = rand(0.8, 3.6); if (Math.random() < (ph === 'inbound' ? 0.6 : 0.22)) continue; const tired = p.sta < 0.5 && Math.random() < 0.75 - p.sta * 0.8, q1 = S.quarter === 1 && ph === 'tipoff';
    if(!mv_ && idleResponse(p,free,tired))continue;
    if (!mv_ && !tired && ph !== 'inbound' && free > 1.8 && Math.random() < 0.34 && blTalk(p, dt)) continue; const own=habit(p,{T:free,move:mv_||ph==='inbound'},db,BLQ.hist,blh0(p),HAB[p.uid]||[]);
    if(own && blDo(p,own,{move:mv_||ph==='inbound'}))continue;
    const L = mv_ ? BLG.walk : tired ? BLG.tired : ph === 'tipoff' || Math.random() < 0.16 ? BLG.warm : p.chat ? BLG.talk : BLG.idle, n = blPick(p, L, { T: ph === 'ft' ? 5 : Math.max(1.6, free), move: mv_ || ph === 'inbound' }); if (n) blDo(p, n, { move: mv_ || ph === 'inbound' });
  }
}
// 比賽進行中：控球的人用空著的手叫戰術、防守的人指位置
function livePlayer(p, dt) {
  p.blT = (p.blT ?? 2) - dt; if (p.blT > 0 || blBusy(p)) return; p.blT = rand(2.2, 6);
  if (ball.holder === p) { if (p.drib && !isUser(p) && !p.mv && !p.post && distB(p) > 7.6 && nearestOpp(p)[1] > 1.9 && speedOf(p) < 4 && Math.random() < 0.75) { const n = blPick(p, BLG.play); if (n) blDo(p, n, { arms: true, mir: p.A.hand === 1, k: 1, move: 1 }); } return; }
  if(isUser(p)||ball.state!=='held'||!ball.holder)return;
  const attack=p.team===ball.holder.team;
  const mark=attack?ball.holder:manOf(p);
  if(!mark)return;
  const options=signalOptions(p,ball,S,mark,nearestOpp(p)[1],distB(attack?p:mark),teams[p.team]);
  if(!options)return;
  const n=chooseSignal(options,p,BLQ.hist,db.by);
  if(n&&blDo(p,n,{move:1,mir:mirrorSignal(n,p,mark)}))p.blOn.signal=ball.holder;
}

// Shared with the film room. No control, locomotion, referee or score writes.
import {Rally, responseCards, profileOf} from './response-book.js';
import {planExchange,exchangeStep} from './score-exchange.js';
const rally=new Rally();
const reactionsOf=p=>p?.A?.an?.reaction?.feel?.responses;
function performResponse(p,card){
  const state=reactionsOf(p),an=p?.A?.an,c=db.by[card?.clip];
  if(!state || !c || !card || card.id!==state.profile?.id || an.ov || p.action ||
    p.A.bl.on || p.fallen || p.dunk || p.post || p.follow || p.pairing ||
    p.A.rim || p.A.fold || p.face?.talk)return false;
  const duration=(c.l-1)/30;
  if(!p.face?.respond(card,duration,4))return false;
  if(!gesture(p,card.clip,{mir:!!p.lefty,inT:.155,outT:.22})){
    p.face.ev=null;
    return false;
  }
  // Play the complete take once, including the authored hold and return.
  an.ov.lp=null;
  an.ov.response=card;
  state.played(card,S.gameT);
  return true;
}
function cueResponse(p,key,delay,to=null,priority=1,three=false){
  const r=reactionsOf(p);
  if(!r?.profile || p.hidden || !p.onCourt || p.fallen)return;
  if(r.pending?.until>S.gameT && r.pending.priority>priority)return;
  r.pending={key,to,priority,three,start:S.gameT+delay,
    until:S.gameT+(key==='stop'||key==='mistake'?4.1:2.45)};
}
function onCourtEvent(k,p,o){
  if(['tutorial','practice','dunk','three'].includes(S.mode))return;
  const t=o.team??p?.team;
  if(t!==0 && t!==1)return;
  const r=reactionsOf(p),now=S.gameT;
  if(k==='score'||(k==='ft'&&o.made)){
    // A confirmed score supersedes any earlier reply to a miss or stop.
    for(const q of players){
      const state=reactionsOf(q);
      if(state)state.pending=null;
      if(q.A?.an.reaction)q.A.an.reaction.exchange=null;
    }
    const strength=rally.score(t,k==='ft'?1:o.three?3:2,S.quarter,now,S,o.shot);
    if(o.short)return;
    if(strength>0)sfx.runLift(strength*(t===0?1:.68),rally.moment,S);
    if(k==='score'){
      const e=o.exchange=planExchange(p,teams[t],o,now,!!rally.moment?.clutch);
      cueResponse(p,'finish',e?.delay??.10,e?.partner,3,o.three);
      if(e)cueResponse(e.partner,e.assisted?'assist':'rally',e.reply,p,2);
      else if(o.asst)cueResponse(o.asst,'assist',.20,null,2);
    }
    // Stagger the responders, leaving the shooter and passer their own beat.
    let lead=null,weight=-1;
    if(strength>.29)for(const q of teams[t]){
      const a=reactionsOf(q)?.profile;
      if(!a||q===p||q===o.asst||q===o.exchange?.partner||q.hidden||q.fallen)continue;
      const w=.57*a.empathy+.43*a.fire+.24*Math.sin(a.actor+rally.points);
      if(w>weight){weight=w;lead=q}
    }
    if(lead)cueResponse(lead,'rally',.24+.15*(1-strength),p,2);
    return;
  }
  if(k==='block'||k==='steal'){
    cueResponse(p,'stop',.15);
    cueResponse(o.on,'mistake',.28);
  }else if(k==='miss'||k==='viol'||k==='ft'){
    cueResponse(p,'mistake',.20);
  }else if(k==='foul'&&r){
    const q=o.on,other=reactionsOf(q);
    if(!other)return;
    const hard=o.kind==='charge'||o.kind==='shoot'?1:.44;
    const by=r.contact(other.profile.id,now,hard*.68);
    const on=other.contact(r.profile.id,now,hard);
    const distance=Math.hypot(p.pos.x-q.pos.x,p.pos.z-q.pos.z);
    const dispute=(by||on) && now-rally.lastDispute>24 && distance<3.6 &&
      !p.fallen && !q.fallen && p.onCourt && q.onCourt;
    cueResponse(p,'whistle',dispute?.24:.33,dispute?q:null,3);
    cueResponse(q,'contact',dispute?.10:.47,dispute?p:null,3);
    if(dispute){
      rally.lastDispute=now;
      r.disputeUntil=other.disputeUntil=now+40;
      // One nearby teammate signals calm. Never move the players together.
      let helper=null,weight=0;
      const upset=on?q:p;
      for(const m of teams[upset.team]){
        if(m===upset||m.fallen||m.hidden)continue;
        const a=reactionsOf(m)?.profile;
        const d=Math.hypot(m.pos.x-upset.pos.x,m.pos.z-upset.pos.z);
        if(!a||d>4.5)continue;
        const w=a.empathy+.42*a.poise-.18*d;
        if(w>weight){weight=w;helper=m}
      }
      if(helper)cueResponse(helper,'talk',.43,upset,3);
    }
  }
}
function responseStep(p,dt,free){
  const an=p.A.an,r=reactionsOf(p);
  if(!r?.profile || (!an.ov?.response && !r.pending))return false;
  if(S.phase==='live' && r.pending && r.pending.key!=='stop' && r.pending.key!=='mistake'){
    r.pending=null;
    if(!an.ov?.response)return false;
  }
  const live=S.phase==='live',ft=S.phase==='ft';
  const hazard=p===ball.holder || p.A.bl.on || p.action || p.fallen || p.follow ||
    p.pairing || p.dunk || p.screening || p.post || p.boxing || p.chat ||
    (ball.state==='pass' && ball.pass?.to===p) ||
    (ft && (S.ft?.shooter===p||S.ft?.stage==='flight')) ||
    (S.phase==='inbound'&&(S.ib?.thrower===p||S.ib?.receiver===p)) ||
    (isUser(p)&&inp.mag>.10);
  if(an.ov?.response){
    if(live||hazard||S.phase==='tipoff'){
      an.ov.out=true;
      p.face?.releaseResponse?.();
      if(p.lookQ?.response)p.lookQ=null;
      return false;
    }
    if(p.lookQ&&(p.lookQ.t-=dt)<=0)p.lookQ=null;
    return true;
  }
  const cue=r.pending;
  if(!cue)return false;
  if(S.gameT>cue.until || (cue.to && (!cue.to.onCourt||cue.to.hidden))){
    r.pending=null;
    return false;
  }
  if(live || hazard || p.cel || an.ov || an.act || S.gameT<cue.start ||
     (S.phase!=='dead'&&S.phase!=='inbound'&&!ft&&S.phase!=='over') ||
     (free<.42 && S.phase!=='dead' && S.phase!=='inbound') || speedOf(p)>3.7)return false;
  // Keep the existing full signature celebration on alternating big makes.
  // A deferred signature must never start on the next possession.
  if(cue.key==='finish' && p.emo?.kind==='sig' && r.signatureNext){
    r.signatureNext=false;
    r.pending=null;
    return false;
  }
  const exchange=an.reaction.exchange?.event;
  // An ordinary assisted basket gets a direct thank-you. Save a big
  // scorer's signature for the finish, and let the passer answer it.
  const thank=exchange?.assisted && cue.key==='finish' && !cue.three &&
    !exchange.clutch && !S.next?.ft && !p.unhook;
  const card=r.choose(thank?'assist':cue.key,c=>{
    if(thank)return c.clip==='gPass' || c.clip==='gThumb' || c.clip==='wChest';
    if(exchange && cue.key==='assist')return c.clip==='gClap' || c.clip==='gClap2' ||
      c.clip==='wHi' || c.clip==='dUp' || c.clip==='wClasp';
    if(c.clip==='gThree2')return cue.three;
    if(c.clip==='gAnd1')return !!S.next?.ft || !!S.ft;
    if(c.clip==='gMadClap'||c.clip==='aInsist'||c.clip==='aThrow')return !!cue.to || r.heat>.65;
    return true;
  },rally.replies);
  if(!performResponse(p,card))return false;
  // Record only on-court event responses that actually started. Keep
  // idle poses, the bench and film-room previews out of this history.
  rally.replies.push(card.slot);
  if(rally.replies.length>10)rally.replies.shift();
  if(cue.key==='finish' && p.emo?.kind==='sig')r.signatureNext=true;
  if(cue.key==='finish'||cue.key==='assist'||cue.key==='rally')p.emo=null;
  if(!exchange && cue.to && cue.to!==p)p.lookQ={q:cue.to,t:1.12,response:true};
  // Expire the generic event gesture replaced by this more specific cue.
  // Explicit pass acknowledgements and pair cues keep their own targets.
  if(p.blq)p.blq=p.blq.filter(e=>e.o.to||e.o.keep);
  return true;
}
function idleResponse(p,free,tired){
  const r=reactionsOf(p);
  if(!r?.profile || r.pending || S.gameT-r.lastCue<4 || free<1.55 || S.phase==='tipoff' ||
     p.chat || p.lookQ || p.cel || p.A.an.act || p.A.bl.on || p.action)return false;
  const m=p.A.an.reaction.feel;
  // Point out positioning to an available teammate during a longer break.
  // Leave pauses for existing team chats, pair greetings and signature idles.
  if(Math.random()>.64)return false;
  let mate=null;
  if(!tired && free>1.8 && Math.random()<.22+.28*r.profile.empathy){
    let best=3.6;
    for(const q of teams[p.team]){
      if(q===p||q.hidden||blBusy(q)||q.chat||q.lookQ||q===ball.holder||blFree(q)<1.2)continue;
      const d=hyp(q.pos.x-p.pos.x,q.pos.z-p.pos.z);
      if(d>1 && d<best){best=d;mate=q}
    }
  }
  const key=mate?'talk':tired||m.wear>.38||m.wet>.48?'rest':'pause';
  // All these takes affect the upper body only. An interruption blends
  // them out, so a long recovery tail need not exclude a gesture forever.
  const card=r.choose(key,c=>!BLQ.hist.includes(c.clip));
  if(!card||!performResponse(p,card))return false;
  if(mate){
    p.lookQ={q:mate,t:1.28,response:true};
    mate.lookQ={q:p,t:1.08,response:true};
  }
  BLQ.hist.push(card.clip);
  if(BLQ.hist.length>22)BLQ.hist.shift();
  m.lastHabit=card.clip;m.habits++;
  return true;
}


// ================= 違例 =================
const resetKeyT = () => { for (const p of players) { p.keyT = 0; p.dkeyT = 0; } };
// NBA Rule 4 VI. A dribble crosses with the ball AND both shoes.
// Use the skinned feet near midcourt. Away from it the sign is unambiguous.
function frontControl(h,s){
  const x=h.pos.x*s;
  if(x<=0 || x>1.25)return x>0;
  if(h.drib && ball.pos.x*s<=0)return false;
  const P=h.A.body.P;
  for(const k of inboundFeet){
    const i=3*k;
    const heel=k===BN.LFoot || k===BN.RFoot;
    if(P[i]*s<=0 && (h.drib || P[i+1]<(heel ? .118 : .070)*h.scale))return false;
  }
  return true;
}
function checkViolations(dt) {
  if (S.phase !== 'live' || S.poss < 0) { resetKeyT(); return; }
  const t = S.poss, s = S.attack[t];
  const h = ball.holder;
  const control = ball.state === 'held' || ball.state === 'pass';
  if (S.keyPoss !== t) { S.keyPoss = t; resetKeyT(); }
  if (h && h !== S.keyHolder) { S.keyHolder = h; if (h.team === t && inKey(h.pos.x, h.pos.z, s)) h.recvInKey = true; }
  if (!control) { resetKeyT(); return; }
  if (h && h.team === t) {
    if(!S.fc && frontControl(h,s))S.fc=true;
    else if(S.fc && !airborne(h) && h.pos.x*s<-.3){violation('回場違例',true);return}
  }else if(!S.fc && ball.state==='pass' && !ball.pass?.deflected && ball.pos.x*s+BALL_R>0){
    // The leading edge of an unheld pass can break the plane before
    // anyone catches it. The eight-second count stops on that frame.
    S.fc=true;ball.pass.crossed=true;
  }
  if(!S.fc){
    S.bcT+=dt;
    if(S.bcT>8){violation('8 秒違例',true);return}
  }
  if (!S.fc) { resetKeyT(); return; }
  for (const p of teams[t]) {
    if (inKey(p.pos.x, p.pos.z, s) && !(p === h && p.action)) {
      p.keyT += dt;
      if (p.keyT > 3) {
        // 裁判的寬容（照 NBA 實際吹法）：
        // 1. 沒拿球、正在往禁區外走（沒有得利）→ 先不吹（最多再給 1.5 秒走出去）
        // 2. 在禁區接到球、正在運球攻擊籃框或背打 → 不吹（出手前都算進攻動作）
        const bx = s * (HX - 2.9), awayV = p.pos.x * s > FT_X ? ((p.pos.x - bx) * p.vel.x + p.pos.z * p.vel.z) / Math.max(0.3, hyp(p.pos.x - bx, p.pos.z)) : 0;
        const leaving = p !== h && p.keyT < 4.5 && (awayV > 0.8 || (!isUser(p) && hyp(p.vel.x, p.vel.z) > 0.5)); // 正被人擋住、繞路走出去也算
        const attacking = p === h && (p.post || p.mv || p.moveOn > 0 || p.queue || (hyp(p.vel.x, p.vel.z) > 0.8 && distB(p) < p.prevDistB) || p.keyT < 3.0 + (p.recvInKey ? 1.5 : 0));
        if (!leaving && !attacking) { S.v3 = (S.v3 || 0) + 1; violation(`3 秒違例 ${tag(p)}`); return; }
      }
      if (p === h) p.prevDistB = distB(p);
    } else { p.keyT = 0; p.recvInKey = false; }
  }
  // 5 秒背身運球：罰球線延伸線以下，背對或側對籃框運球超過 5 秒
  if (h && h.team === t && h.drib && !h.action && !airborne(h)) {
    const bx = basketX(t), toB = Math.atan2(bx - h.pos.x, -h.pos.z), off = Math.abs(Math.atan2(Math.sin(h.facing - toB), Math.cos(h.facing - toB)));
    if (h.backC !== h.catchT) { h.backC = h.catchT; h.backT = 0; }   // 每次接到球重新算；原本上一次背打累積的秒數會留著，下一次才頂兩三秒就被吹
    if (h.pos.x * s > FT_X && (h.post || off > 1.2)) { h.backT = (h.backT || 0) + dt; if (h.backT > 5 + 1e-8) { h.backT = 0; violation(`5 秒背身運球違例 ${tag(h)}`); return; } } else h.backT = 0;
  }
  for (const p of teams[1 - t]) {
    let guarding = false; for (const q of teams[t]) if (hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < 1.7) { guarding = true; break; }
    // 防有球的人不必貼到一臂之內（NBA 規則 10 第 7 節 e）：上來補防持球人的（他切進來、或起步上籃）到他 3.2 公尺內就不算；
    // 他還在更外面、正往裡面切時，籃下等他的人先停錶（d(5)：馬上就要變合法），不然人會在他切進來的那一刻被趕出禁區
    let wait = false; if (!guarding && h && h.team === t && helpingNow(p)) { if (hyp(h.pos.x - p.pos.x, h.pos.z - p.pos.z) < 3.2) guarding = true; else wait = true; }
    if (inKey(p.pos.x, p.pos.z, s) && !guarding) {
      if (!wait) p.dkeyT += dt;
      if (p.dkeyT > 3 && !(p.dkeyT < 4.2 && !isUser(p) && (Math.abs(p.vel.z) > 0.6 && p.vel.z * p.pos.z > 0 || p.vel.x * s < -0.8 || (p.d3o && hyp(p.vel.x, p.vel.z) > 0.5)))) { // 已經在往外走就先不吹（正被人擋住、繞路走出去也算，跟進攻三秒同一個標準）
        S.d3 = (S.d3 || 0) + 1; sfx.whistle(); cast(['fd3'], { pri: 5, ttl: 1.5 });
        // Technical free throw, offensive possession and at least 14.
        // No personal foul is charged for defensive three seconds.
        p.dkeyT=0;
        S.shotClock=Math.max(14,S.shotClock);
        const shooter = teams[t].slice().sort((a, b) => b.ft - a.ft)[0];
        deadBall({ ft: true, shooter, n: 1, keep: true }, 1.3);
        S.keepAfterFT={team:t,x:s*FT_X,z:((h||ball).pos.z<0?-1:1)*(HZ+.45)};
        return;
      }
    } else p.dkeyT = 0;
  }
}


// ================= 場邊人員：裁判、板凳、教練、啦啦隊、吉祥物 =================
// 全部是真人比例的骨架動作：走路用動作匹配，站、坐、拍手、手勢播整段動作，一段接一段不重複
const staff = [];
function makeStaff(model, x, z, yaw, o = {}) { const p = { staff: true, model, team: o.team ?? -1, num: staff.length, A: null, pos: V3(x, 0, z), vel: V3(), facing: yaw, jy: 0, action: null, spd: 1, sta: 1, home: V3(x, 0, z), homeYaw: yaw, scale: 1, amb: null, ...o }; staff.push(p); return p; }
const refs = [makeStaff('rf', 0, -HZ - 0.6, 0, { kind: 'ref', role: 0 }), makeStaff('rf', HX + 0.6, 3.2, -Math.PI / 2, { kind: 'ref', role: 1, tone: 0xeee2d8 }), makeStaff('rf', 5, HZ + 0.5, Math.PI, { kind: 'ref', role: 2, tone: 0xdccdc2 })], referee = refs[0];
function attachStaff(p) { const c = CH[p.model]; if (!c || p.A) return; const t = p.team < 0 ? null : PALETTE[S.colors[p.team]], m = charMaterial(c, { pri: t ? t.color : p.pri || 0xffffff, trim: t ? t.trim : p.trim || 0xffffff, cut: p.wear ? c.jp[1] + 0.05 : 0, nk: p.wear && p.v === 'A' ? 0xc99a78 : 0, legs: p.wear ? [c.jp[1] + 0.05, 0x1b1d24] : null }); p.face = new Face(m, p.num * 3); if (p.tone) m.color.set(p.tone); p.A = new Actor(db, c, m, sets, 200 + p.num * 7); p.A.body.group.visible = false; scene.add(p.A.body.group); p.A.an.place(p.pos.x, p.pos.z, p.facing); if (p.kind === 'dancer') p.A.hands = ['fist', 'fist']; if (p.hairDo && HAIRF[p.hairDo.style]) p.hair = new Hair(HAIRF[p.hairDo.style], c, p.A.body, p.hairDo); if (p.kind === 'caster') wearHeadset(p); }
// 播放循環片段（坐、站、鼓掌…）；name=null＝回到一般走動
const HANDS = { rFoul: [0, 'fist'], rThree: ['open', 'open'], rTwo: [0, 'point'], rOut: ['open', 'open'], cYell: [0, 'point'], cFist: [0, 'fist'], cShout: ['open', 'open'], cClap: ['open', 'open'], cAngry: ['open', 'open'], bUp3: ['open', 'three'], bUpA: ['fist', 'fist'], bWave: [0, 'fist'], bClap: ['open', 'open'], bDrink: [0, 'ball'], cBoard: ['ball', 'point'] };
const FOLDS = { cArms: 1, bBack: 1 };
function amb(p, name, o = {}) {
  const an = p.A.an; if (!name) p.A.seat = null; if (!name || !db.by[name]) { p.A.fold = null; if (p.amb) { p.amb = null; if (an.act) an.endAct(); an.hipY = 0; an.hl = 0.1; if (p.kind !== 'dancer') p.A.hands = null; } return; }
  if (p.amb !== name || !an.act) { const first = p.amb !== name, c = db.by[name], r = first && !o.from0 ? Math.floor(rand(0, Math.max(1, c.l * 0.7))) : o.start || 0; p.amb = name; an.hl = o.hl || 0.12; an.play(name, { from: r, to: o.to, rate: (o.rate || 1) * (o.sync ? 1 : rand(0.95, 1.05)), key: o.tgt ? c.l - 6 : null, tgt: o.tgt, gain: 1.2, mir: o.mir, hold: o.hold }); an.act.amb = true; if (name === 'bChin2' || name === 'bHide') an.act.flat = true; if (o.tgt) an.act.key = c.s + c.l - 6; p.cel = c.j && (c.j.hd || c.j.lk != null) ? { O: an.act, H: (c.j.h || ['relax', 'relax']).map(handSeq), mir: !!o.mir, J: c.j, s: c.s, full: 1 } : null; if (!o.bench && c.j && c.j.fx && p.face) emo(p, pick(c.j.fx), Math.min(3, c.l / 30), 1, 0.1); if (p.kind !== 'dancer') { const h = HANDS[name] || (c.j && c.j.h); p.A.hands = h && !(p.model === 'co1' && h.some(x => x === 'fist' || x === 'point')) ? (o.mir ? [h[1], h[0]] : h) : null; } }
  p.A.fold = FOLDS[name] ? (p.foldS ||= { s: Math.random() < .5 }) : null; an.hipY = o.hipY || 0;
}
const ambOn = p => !!(p.amb && p.A.an.act && p.A.an.act.amb), seq = (p, name, o) => { p.amb = null; amb(p, name, { from0: true, hl: 0.2, ...o }); };
function pickW(L, not) { let t = 0; const M = L.filter(x => x[0] !== not && db.by[x[0]] || x[0] === 'walk'); for (const x of M) t += x[1]; let r = Math.random() * t; for (const x of M) if ((r -= x[1]) <= 0) return x[0]; return M[0][0]; }
function turnTo(p, yaw, dt) { const a = p.A.an.root, e = wrap(yaw - a.yaw); if (Math.abs(e) > 0.02) a.yaw = wrap(a.yaw + clamp(e, -1.2 * dt, 1.2 * dt)); }

// ---- 裁判三人組：後方裁判跟在球後面、底線裁判先跑到底線、邊線裁判在罰球線延伸處；攻守交換時前兩位互換 ----
const SIG2 = { block: 'sgBlock', charge: 'sgCharge', reach: 'sgHand', shoot: 'sgHand', loose: 'sgHand' };
function refSignal(k, o = {}) { if (S.phase === 'contest3') return; let best = refs[0], bd = 1e9; for (const r of refs) { if (!r.A) continue; const d = hyp(r.pos.x - ball.pos.x, r.pos.z - ball.pos.z) + (r.role === 2 ? 3 : 0); if (d < bd) { bd = d; best = r; } } best.sig = { k, n: 0, dir: o.dir }; }
// 裁判伸手指的方向：dir＝接下來進攻的方向（世界座標 x 正負）；clip 本身用右手指
const sigMir = (r, dir) => dir != null && Math.sign(-Math.cos(r.facing) || 1) !== dir;
function refClips(r) { const g = r.sig, k = g.k; if (SIG2[k]) return ['rFoul', SIG2[k]]; if (k === 'travel') return ['rTravel']; if (k === 'goal3') return ['rThree']; if (k === 'goal') return ['rTwo']; return ['rOut']; }
// 裁判走線外：從邊線到底線、從底線到邊線都繞過轉角，不斜穿球場（人已經在場內時直接走出去）
function refWay(r, tx, tz) {
  const x = r.pos.x, z = r.pos.z, side = Math.abs(z) > HZ - 0.6, base = Math.abs(x) > HX - 0.6;
  if (Math.abs(tx) > HX && side && Math.abs(x - tx) > 1.6) return [Math.sign(tx) * (HX + 0.5), Math.sign(z) * (HZ + 0.42)];
  if (Math.abs(tz) > HZ && base && Math.abs(z) < HZ - 1.2) return [Math.sign(x) * (HX + 0.6), Math.sign(tz) * (HZ + 0.6)];
  return null;
}
function updateReferee(dt) {
  const s = S.poss >= 0 ? S.attack[S.poss] : S.refS || 1, bx = ball.pos.x, bz = ball.pos.z; if (s !== S.refS && S.phase !== 'ft' && !(S.rb && S.rb.ft)) { if (S.refS) for (const r of refs) if (r.role > 0) r.role = 3 - r.role; S.refS = s; }   // 換邊：底線裁判變成同一側邊線的追蹤裁判、那一側邊線的裁判跑去另一頭底線，對面邊線的裁判留在自己那條線（NBA 三人制的走法）
  // 跳球結束：三位裁判各自去最近的位置（底線、兩條邊線），拋球的人不會從人群裡一路跑到底線
  if (S.phase === 'tipoff') S.refTip = true; else if (S.refTip && S.poss >= 0) {
    S.refTip = false; const at = [[s * (HX - 9.4), -HZ - 0.3], [s * (HX + 0.6), 2], [s * (HX - 5.6), HZ + 0.4]], cost = q => q.reduce((c, role, i) => c + hyp(refs[i].pos.x - at[role][0], refs[i].pos.z - at[role][1]) ** 2, 0);
    let b = null; for (const q of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) if (!b || cost(q) < cost(b)) b = q; b.forEach((role, i) => { refs[i].role = role; });
  }
  const tip = S.phase === 'tipoff', ft = S.phase === 'ft' && S.ft, fs = ft ? S.attack[S.ft.team] : s, shot3 = ball.state === 'shot' && ball.shot && ball.shot.three && !ball.missed ? ball.shot : null;
  refs.forEach((r, i) => { if (!r.A || r.hidden) return; let tx, tz, w = null; const an = r.A.an;
    if (S.phase === 'timeout' || S.phase === 'break') { tx = [-2.75, 2.35, 3.15][i]; tz = -HZ - 0.5 - (i === 2 ? 0.2 : 0); } /* 站在記錄台兩側，不擋到轉播台 */
    else if (tip) { if (r === referee) { if (r.amb) w = 'toss'; else { tx = 0; tz = -HZ - 0.3; } } else { tx = i === 1 ? -6.5 : 6.5; tz = i === 1 ? -HZ - 0.3 : HZ + 0.4; } }
    else if (r.role === 1) { const adm = ft && S.ft.stage !== 'aim' && S.ft.stage !== 'flight'; tx = adm ? fs * (HX - 0.75) : fs * (HX + 0.62); tz = adm ? 0.7 : ft ? 3.2 : clamp(bz * 0.5 + 2.6, -1.4, 5.2); if (S.phase === 'inbound' && S.ib && Math.abs(S.ib.spot.x - tx) < 1.5 && Math.abs(S.ib.spot.z - tz) < 1.8) tz = S.ib.spot.z + 2.2; }
    else if (r.role === 0) { tx = ft ? fs * (HX - 8.6) : S.fc ? fs * (HX - 9.4) + clamp((bx - fs * 7) * 0.3, -1.4, 1.4) : clamp(bx - s * 3.2, -12.6, 12.6); tz = -HZ - 0.32; if (S.ib && S.phase === 'inbound' && hyp(S.ib.spot.x - tx, S.ib.spot.z - tz) < 1.6) tx += (tx < S.ib.spot.x ? -1 : 1) * 1.8; }
    else { tx = ft ? fs * (HX - 6) : S.fc ? fs * (HX - 5.6) : clamp(bx + s * 1.4, -8.5, 8.5); tz = HZ + 0.42; if (S.ib && S.phase === 'inbound' && hyp(S.ib.spot.x - tx, S.ib.spot.z - tz) < 1.6) tx += 1.9; }
    const rs = rbSpot(r); if (rs) { tx = rs[0]; tz = rs[1]; } else if (S.refCut && !w) { r.sig = r.argue = r.arm = null; amb(r, null); setPos(r, tx, tz, dirTo({ pos: { x: tx, z: tz } }, bx, bz)); }   /* 畫面切回球場：另外兩位裁判也直接在自己的位置上，不會從記錄台邊穿過球場跑過去 */
    // 手勢
    const g = r.sig; if (g && !w) { const C = refClips(r); if (!ambOn(r) || (g.n === 0 && !g.on)) { if (g.n < C.length) { g.on = true; const n = C[g.n++], mir = (n === 'rOut' || n === 'rTravel') && sigMir(r, g.dir); seq(r, n, { hl: 0.13, mir, start: n === 'rThree' ? 66 : n[0] === 's' ? 6 : 0 }); } else { r.sig = null; amb(r, null); } } w = 'sig'; }
    else if (!w && shot3 && r.role !== 1 && !r.amb && (r.role === 0) === (shot3.shooter.pos.z < 1.5)) { seq(r, 'rThree', { hl: 0.14, start: 8, hold: { f: db.by.rThree.s + 32, r: 0.02 } }); r.arm = shot3; }
    if (r.arm) { if (ball.shot !== r.arm || ball.missed || ball.state !== 'shot') { r.arm = null; if (r.amb === 'rThree' && an.act && !r.sig) { an.act.hold = null; an.act.to = db.by.rThree.s + 58; } } w = w || 'arm'; }
    if (r.argue && !w && !g) { const q = r.argue; q.t -= dt; q.w -= dt; if (q.t <= 0 || S.phase === 'live' || S.phase === 'inbound') { r.argue = null; if (r.amb) amb(r, null); } else if (q.w <= 0) { w = 'talk'; if (!q.on) { q.on = true; seq(r, pick(['gCalm', 'gNo', 'aOpen', 'eShrug2', 'aHands', 'hBack', 'aSelf', 'gEyes', 'tSmall'].filter(n => db.by[n])), { hl: 0.2, tgt: null }); } else if (!ambOn(r)) { r.argue = null; amb(r, null); } } }
    if (r.amb === 'rThree' && ambOn(r)) w = w || 'arm'; if (r.amb && !ambOn(r) && !r.sig) amb(r, null);
    const offering=ft && ft.b?.has && r===ftRef();
    // After collecting a miss the lead can stop facing the baseline.
    // Step around a planted foot to square up before the bounce. The
    // tiny yaw correction used by an idle pose can take ten seconds.
    if(offering && !w && !ft.b.serve){
      const b=ft.b;
      const behind=Math.abs(wrap(dirTo(r,ft.shooter.pos.x,ft.shooter.pos.z)-r.facing));
      // Let the last walking stride finish before planting a pivot.
      b.settled=speedOf(r)<.25 && !r.going && behind>.51 ? (b.settled||0)+dt : 0;
      an.pvOn=!!an.pvS?.st || b.settled>.14;
    }else if(an.pvOn)an.pvOn=false;
    if(!an.pvOn && an.pvH>=0)an.pvH=-1;
    // The lead can still be sprinting to the baseline on an early
    // foul. Open toward the return pass and brake before the catch,
    // then turn down court once both hands have absorbed the ball.
    const back=S.rb?.ft && S.rb.r===r ? S.rb : null;
    const collect=back && (back.st==='pass' || back.st==='air' || back.st==='ref');
    if (r.A.bl.on && !offering && !(S.rb && S.rb.r === r)) r.A.drop(); if (!(S.rb && S.rb.r === r && S.rb.st === 'air')) r.A.reach[0] = r.A.reach[1] = null;
    if(back?.st==='loose' && (back.ask || back.cu)){
      // For a return from beyond the court the cut hides the fetch,
      // but the official must already have both hands ready on return.
      const H=rbHands(r,1,ft?.shooter.pos || S.next?.shooter?.pos || ball.pos);
      r.A.reach[0]=H[0];r.A.reach[1]=H[1];
    }
    if (!w) { let dodge = false; for (const p of players) { if (rs || dodge || !p.onCourt) continue; const dx = tx - p.pos.x, dz = tz - p.pos.z, ex = dx - p.vel.x * 0.45, ez = dz - p.vel.z * 0.45; if (hyp(dx, dz) < 0.9 || hyp(ex, ez) < 1.15 || hyp(r.pos.x - p.pos.x - p.vel.x * 0.3, r.pos.z - p.pos.z - p.vel.z * 0.3) < 0.95) { tz += tz > 0 || r.role === 1 ? 0.8 : -0.5; dodge = true; } }   /* 有球員衝過來（救球、撲球、踩出界）：提早往外讓開，不會被穿過去 */
      // Go around the outside of the two rebounders instead of
      // queuing behind one on the way in from the sideline.
      const corner=offering && Math.abs(r.pos.z)>KEY_HALF+.05 && fs*r.pos.x<HX-1.32;
      if(corner)tz=Math.sign(r.pos.z)*(KEY_HALF+1.66);
      const via = !rs && !dodge && S.phase !== 'timeout' && S.phase !== 'break' ? refWay(r, tx, tz) : null; if (via) { tx = via[0]; tz = via[1]; }
      const d = hyp(tx - r.pos.x, tz - r.pos.z) + (via ? 6 : 0), v = dodge && d > 0.15 ? 3.4 : d > 6 ? 5.8 : d > 2.4 ? 4 : 1.6; if (r.amb) amb(r, null);
      const speed=!corner && !(dodge && d>.15) && d<1 && !(r.going && d>.3) ? 0 : v;
      const face=collect && back.st!=='pass' ? dirTo(r,back.from.x,back.from.z) :
        S.phase==='timeout' || S.phase==='break' ? [.35,.5,-.9][i] :
        offering ? dirTo(r,ft.shooter.pos.x,ft.shooter.pos.z) : dirTo(r,bx,bz);
      walkTo(r,tx,tz,collect?Math.min(speed,1.1):speed,face,false,collect);
      r.going=d>.35 && (r.going || d>1);
      r.A.setMode(collect && back.st==='ref' || offering && !speed ? 'hold' : 'free');
    }
    r.A.look = offering ? headOf(ft.shooter,ft.b.sight??=V3()) : w === 'talk' && r.argue ? headOf(r.argue.q, _hd).clone() : w === 'sig' || S.phase === 'timeout' ? null : ball.pos; stepActor(r, dt);
    if (w === 'talk' && r.argue) turnTo(r, dirTo(r, r.argue.q.pos.x, r.argue.q.pos.z), dt * 2); else if (w === 'sig' || w === 'arm') turnTo(r, Math.abs(r.pos.x) > HX ? dirTo(r, 0, 0) : r.pos.z < 0 ? 0 : Math.PI, dt * 1.5); });
  S.refCut = false; refBodies(dt);
  // The lead sometimes collects the return near midcourt. Resolve
  // contact *after* players and officials have stepped around each
  // other, including the handoff tick before the walk to the line.
  if(ft?.b?.has){
    const r=ftRef();
    if(r?.A.bl.on)ftServe(r,ft.b,dt);
  }else if(S.rb?.ft){
    const R=S.rb,a=R.r.A;
    if(R.st==='ref' && a.bl.on)ftServe(R.r,R,dt);
    else if(R.st==='air' && R.T-R.t<.12)a.seatPass(ball.pos,dt,'brush');
  }
  if(tip && !S.tip.tossed && referee.A)holdToss();
}

// ---- 板凳球員：前傾看球、靠著椅背、拍手、聊天、擦汗、喝水；好球跳起來慶祝再坐下 ----
const SEAT_H = 0.46, SITS = [['bLean', 5], ['bBack', 3], ['bTalk', 2], ['bClap', 1.2], ['bTowel', 0.7], ['bDrink', 0.7], ['bElbow', 3], ['bChinL', 1.2], ['bWideS', 2], ['bPropB', 1.5], ['bChin2', 1], ['bClaspK', 1.6], ['bFold', 1.2], ['bChinR', 1.4], ['bAnkle', 1.2], ['bChat', 1.6], ['bHide', 0.12]];
const seatOpt = (p, n, c) => ({ hipY: SEAT_H + 0.155 - (db.by[n].sit || 0.56) * p.A.k, tgt: { x: c.x, z: c.z + (n === 'bBack' || n === 'bDrink' ? 0.09 : 0.04), yaw: 0 }, hl: 0.24 });
// 場邊的人幾格算一次：畫面裡 k 格一次、畫面外 6 格一次；回傳這一格要走幾格的時間（0＝這格不算）
const beat = (p, n, k) => { const m = p.A.body.seen === false ? 6 : k; return n % m === 0 ? m : 0; };
import {BenchWatch,benchCue} from './bench-reaction.js';
const benchWatch=new BenchWatch();
function updateBench(dt) {
  if (globalThis.LITE) return;   // 測試用：大量對打時不算板凳的動作
  const event=benchWatch.read(S,ball,rally);
  const beatId=event ? (S.score[0]+S.score[1]+S.quarter)%5 : 0;
  S.benchT = (S.benchT || 0) + 1; for (let t = 0; t < 2; t++) roster[t].forEach((p, i) => {
    if(p.onCourt || p.hidden || !p.A || p.walkTo || p.chair<0 || S.phase==='timeout'){
      if(p.react)p.react=null;
      if(p.benchLook)p.benchLook=null;
      if(p.onCourt || p.hidden || !p.A)return;
    }
    if (p.chair < 0) { const c = benchSeat(p); if (!p.walkTo) { setPos(p, c.x, c.z + 0.05, 0); p.A.an.fresh = true; } }
    if (S.phase === 'timeout') { const c = (t === 0 ? -1 : 1) * 6.4, a = i / 5 * Math.PI * 2 + 0.6; amb(p, null); walkTo(p, c + Math.cos(a) * 1.75, -(HZ + 0.7) + Math.sin(a) * 1.05, 2.2, Math.atan2(c - p.pos.x, -(HZ + 0.7) - p.pos.z)); p.A.look = null; p.react = null; p.walkTo = CHAIRS(t)[p.chair]; p.A.setMode('rest'); stepActor(p, dt); return; }
    const c = CHAIRS(t)[p.chair]; if (p.walkTo) { const d = hyp(p.walkTo.x - p.pos.x, p.walkTo.z + 0.42 - p.pos.z); if (d > 0.3) { amb(p, null); walkTo(p, p.walkTo.x, p.walkTo.z + 0.42, 1.9, 0, true); p.A.look = null; stepActor(p, dt); return; } p.walkTo = null; seq(p, 'bUp3', { ...seatOpt(p, 'bUp3', c), start: 112 }); }
    if(event && (event.kind!=='recovery' || event.secured===t)){
      const profile=reactionsOf(p)?.profile;
      if(profile){
        p.react=benchCue(event,profile,t,p.chair,beatId);
        p.benchLook=null;
      }
    }
    const cue=p.react;
    if(cue && (cue.t-=dt)<=0){
      p.react=null;
      const r=reactionsOf(p);
      if(cue.bench){
        const card=cue.context && r?.choose(cue.context);
        if(card && p.face?.respond(card,1.45,3))r.played(card,S.gameT);
        else if(cue.face)p.face?.play(cue.face,1.23,3,.095);
        if(cue.look)p.benchLook={to:cue.look,until:S.gameT+1.06};
        // A standing player must finish the authored descent before a
        // seated pose can take over. Never snap a rising hip to the seat.
        if(!ambOn(p) || (p.amb!=='bUp3' && p.amb!=='bUpA')){
          seq(p,cue.n,{...seatOpt(p,cue.n,c),hl:.17,bench:true,sync:true,
            start:cue.start,to:cue.to,rate:cue.rate,mir:cue.mir});
          if(!p.cel){p.A.hd=null;p.A.lkw=1}
        }
      }else{
        const card=cue.cheer && r?.choose('rally');
        if(card && p.face?.respond(card,1.4,3))r.played(card,S.gameT);
        seq(p,cue.n,{...seatOpt(p,cue.n,c),hl:.16});
      }
    }
    if (!ambOn(p)) { const n = pickW(SITS, p.amb), first = !p.amb; seq(p, n, { ...seatOpt(p, n, c), start: first ? Math.floor(rand(0, db.by[n].l * 0.7)) : 0 }); if (first) p.A.an.fresh = true; }
    const gaze=p.benchLook;
    if(gaze && (S.gameT>=gaze.until || !gaze.to.onCourt || gaze.to.hidden || !gaze.to.A))p.benchLook=null;
    p.A.look=p.benchLook ? headOf(gaze.to,p.benchPoint??=V3()) :
      p.amb==='bTalk'||p.amb==='bTowel'||p.amb==='bHide'?null:ball.pos;
    const up = p.amb === 'bUpA' || p.amb === 'bUp3'; p.A.seat = up ? null : (p.sitP ||= { z: 0, y: 0.95 }); p.sitP && (p.sitP.z = c.z - 0.185); const n = up && p.A.body.seen !== false ? 1 : beat(p, S.benchT + i + t * 5, 3); if (n) stepActor(p, dt * n);
  });
}
function benchReact(team, big) {
  const level=rally.level(team,S.gameT);
  for(const q of roster[team]){
    if(q.onCourt||q.hidden||q.chair<0||q.react)continue;
    const r=reactionsOf(q),a=r?.profile;
    const normal=Math.random()<(big?.85:.30);
    const rise=level>.25 && a && level+.48*a.fire>.64;
    if(!normal&&!rise)continue;
    const take=normal?(big?pick(['bUpA','bUp3']):'bClap'):'bClap';
    const delay=normal?rand(.05,big?.5:.8):.28;
    q.react={n:rise?(a.fire>.65?'bUpA':level>.8?'bUp3':'bClap'):take,
      t:rise?.08+.32*(1-a.fire)+.062*(q.chair%4):delay,cheer:rise};
  }
}

// ---- 教練：抱胸、插腰、蹲著看、拍手、指揮、抗議、握拳、抱頭；暫停時拿戰術板畫戰術 ----
const coaches = []; for (const t of [0, 1]) coaches.push(makeStaff(t ? 'co2' : 'co1', (t ? 1 : -1) * 3.3, -(HZ + 1.15), 0, { kind: 'coach', side: t }));
const C_TALK = [['dGo', 1], ['dStop', 1], ['dSweep', 1], ['dHail', 0.7], ['dWaveL', 0.7], ['dSignal', 0.8], ['dThere', 1.2], ['dCome', 1.2], ['dSideL', 0.8], ['aChop', 1], ['aBig', 0.7], ['aOut', 0.8], ['tTell', 0.8], ['tSide', 0.8], ['cTeach2', 1], ['gCalm', 1.2], ['gRotate', 1], ['gSpot', 1], ['gTellD', 1], ['gBack', 0.8], ['hChin', 1.3], ['iHips', 1], ['iWatch', 0.8], ['iStill', 0.8], ['iHipB', 1], ['hHips', 1], ['hBack', 0.8]], C_DEF = [...C_TALK, ['cArms', 3], ['cYell', 2], ['cClap', 2], ['cCrouch', 1.2], ['cHips', 1.2], ['cShout', 1.6], ['walk', 2.5]], C_OFF = [...C_TALK, ['kOne', 0.8], ['kTwo', 0.8], ['kMotion', 0.9], ['kFist', 0.8], ['cArms', 3], ['cHips', 2], ['cYell', 1.4], ['cShout', 1.4], ['cCrouch', 1.2], ['walk', 2.5]];
function coachReact(t, n, p = 1) { const c = coaches[t]; if (c && c.A && Math.random() < p) c.react = { n, t: rand(0.1, 0.45) }; }
function updateCoach(c, i, dt) {
  const s = i ? 1 : -1, n = extras.n; if (S.phase === 'timeout' || S.phase === 'break') { const hx = s * 6.4, hz = -(HZ + 0.6); if (hyp(c.pos.x - hx, c.pos.z - hz) > (c.amb === 'cBoard' ? 1.2 : 0.4)) { amb(c, null); walkTo(c, hx, hz, 1.9, 0, true); } else if (!ambOn(c)) seq(c, 'cBoard', { tgt: { x: hx, z: hz, yaw: 0 } }); c.tx = null; c.react = null; c.A.look = null; }
  else { if (c.react && (c.react.t -= dt) <= 0) { seq(c, c.react.n, { hl: 0.2 }); c.react = null; c.tx = null; }
    if (!ambOn(c) && c.tx == null) { const m = pickW(S.poss === i ? C_OFF : C_DEF, c.amb || 'cBoard'); if (m === 'walk') { c.tx = s * rand(2.7, 6.9); amb(c, null); } else seq(c, m, { hl: m === 'cCrouch' || c.amb === 'cCrouch' ? 0.42 : 0.24 }); }
    if (c.tx != null) { const d = hyp(c.pos.x - c.tx, c.pos.z - c.home.z); if (d < 0.3) c.tx = null; else walkTo(c, c.tx, c.home.z, 1.25, 0, true); } c.A.look = ball.pos; }
  c.A.setMode('free'); if ((n + i) % 2 === 0) { stepActor(c, dt * 2); if (c.amb) { turnTo(c, 0, dt * 2); const r = c.A.an.root, z = S.phase === 'timeout' || S.phase === 'break' ? -(HZ + 0.6) : c.home.z; r.z += clamp(z - r.z, -0.12 * dt, 0.12 * dt); } }
}

// ---- 啦啦隊（拿彩球）、吉祥物 ----
const dancers = []; let mascot = null;
// 啦啦隊六個人各自的髮型（模型是光頭，頭髮另外長，跳舞時會甩）：髮型、髮根色、髮尾色、髮圈／緞帶色
const DHAIR = [['queen', 0x17110e, 0x2c1e17, 0xf2f2f2], ['shortpony', 0x231610, 0x3a261b, 0x1f4fd0], ['ace', 0x15100d, 0x2a1c15, 0x1f4fd0], ['samurai', 0x1c130f, 0x33231a, 0xf2f2f2], ['violet', 0x2a1a12, 0x4a3122, 0xf2f2f2], ['shadow', 0x15100d, 0x2a1c15, 0x1f4fd0]];   // 都是綁起來的髮型：舉手、跳起來時不會和手臂、肩膀打架
if (params.get('dh')) params.get('dh').split(',').forEach((n, i) => { if (n && DHAIR[i]) DHAIR[i][0] = n; });   // 測試用：?dh=髮型,髮型…
for (let i = 0; i < 6; i++) { const s = i < 3 ? -1 : 1, k = i % 3, row = i % 2, col = Math.floor(i / 2); const d = makeStaff(i % 2 ? 'ch4' : 'ch3', s * (HX + 1.35 + (k === 1 ? 0.25 : 0)), -2.9 - k * 1.25, s > 0 ? -1.15 : 1.15, { team: 0, kind: 'dancer', hairDo: { style: DHAIR[i][0], base: DHAIR[i][1], tip: DHAIR[i][2], ribbon: DHAIR[i][3] } }); d.spot = V3((col - 1) * 2.6 + (row ? 1.3 : 0) - 0.65, 0, row ? -1.1 : 1.0); dancers.push(d); }
mascot = makeStaff('ms', HX + 1.7, 3.4, -1.9, { team: 0, kind: 'mascot' }); mascot.spot = V3(5.0, 0, 0.6);   // 站旁邊，不擋啦啦隊
// ---- 底線攝影記者：跪著或坐著拍，鏡頭跟著球轉，沒球的時候放下來看照片；好球時閃光燈此起彼落 ----
const PH_CLIP = { pKneel: [58, 128], pSit: [2, 62] };
const photogs = [[-1, 2.15, 'pSit', 'co2', 0xffffff], [-1, 4.55, 'pKneel', 'co1', 0xd9cfc8], [1, 1.95, 'pKneel', 'co2', 0xe8ddd4], [1, 5.75, 'pSit', 'co1', 0xffffff]].map(([s, z, clip, m, tone], i) => { const p = makeStaff(m, s * (HX + 1.98), z, -s * Math.PI / 2, { kind: 'photo', tone }); p.clip = clip; p.cw = 1; p.ct = 3 + i * 2; p.aim = p.homeYaw; p.fl = []; p.cam = { p: V3(0, -5, 0), d: V3(0, 0, 1) }; return p; });
function photoFlash(big) { for (const p of photogs) for (let i = 0, n = big ? 1 + (Math.random() * 3 | 0) : Math.random() < 0.35 ? 1 : 0; i < n; i++) p.fl.push(rand(0.05, 1.5)); }
function updatePhoto(p, dt) {
  const R = PH_CLIP[p.clip], an = p.A.an, live = S.phase === 'live' || S.phase === 'ft' || S.phase === 'tipoff'; if (!ambOn(p)) seq(p, p.clip, { start: R[0], to: R[1], rate: 0.6, hl: 0.35 });
  p.ct -= dt; if (p.ct < 0) { p.low = !p.low && !(live && ball.pos.x * p.pos.x > 0); p.ct = p.low ? rand(1.6, 3.4) : rand(5, 13); } else if (p.low && live && ball.pos.x * p.pos.x > 0) p.low = false; p.cw = lerp(p.low ? 0 : 1, p.cw, damp(0.13, dt));
  const b = p.A.body.P, y0 = p.homeYaw, a = clamp(wrap(dirTo(p, ball.pos.x, ball.pos.z) - y0), -1, 1); p.aim += wrap(y0 + a - p.aim) * (1 - damp(0.16, dt)); turnTo(p, y0 + a * 0.75, dt);
  const hd = BN.Head * 3, ch = BN.UpperChest * 3, sy = Math.sin(p.aim), cy = Math.cos(p.aim), d = hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z), el = clamp((ball.pos.y - b[hd + 1]) / Math.max(2, d), -0.2, 0.5) * p.cw - 0.5 * (1 - p.cw), ce = Math.cos(el), C = p.cam; C.d.set(sy * ce, Math.sin(el), cy * ce);
  const w = p.cw, ex = b[hd] + sy * 0.215, ey = b[hd + 1] + 0.055, ez = b[hd + 2] + cy * 0.215, lx = b[ch] + sy * 0.34, ly = b[ch + 1] - 0.14, lz = b[ch + 2] + cy * 0.34; C.p.set(lerp(lx, ex, w), lerp(ly, ey, w), lerp(lz, ez, w));
  p.A.reach[1] = { x: C.p.x - cy * 0.085, y: C.p.y - 0.01, z: C.p.z + sy * 0.085, w: 1, hl: 0.02, n: [cy, 0, -sy] }; p.A.reach[0] = { x: C.p.x + C.d.x * 0.1 + cy * 0.012, y: C.p.y + C.d.y * 0.1 - 0.075, z: C.p.z + C.d.z * 0.1 - sy * 0.012, w: 1, hl: 0.02, n: [0, 1, 0] };
  p.A.look = p.low ? C.p : ball.pos; stepActor(p, dt); p.flash = 0; for (let i = p.fl.length - 1; i >= 0; i--) { p.fl[i] -= dt; if (p.fl[i] <= 0) { p.fl.splice(i, 1); p.flash = 1; } }
}
// ---- 記錄台：計時、記錄人員打字、交談，視線跟著比賽 ----
const desk = [['rf', -2.95, 0xffffff], ['co2', 2.95, 0xf2e8e0]].map(([m, x, tone]) => { const p = makeStaff(m, x, -(HZ + 2.42), 0, { kind: 'desk', tone }); p.dt = rand(0, 5); return p; });
function updateDesk(p, dt) {
  if (!ambOn(p)) { const n = pickW([['dType', 3], ['dTalk', S.phase === 'live' ? 0.5 : 2]], null), first = !p.amb; seq(p, n, { hipY: 0.79 - (n === 'dType' ? 0.6 : 0.645) * p.A.k, tgt: { x: p.home.x, z: p.home.z, yaw: 0 }, hl: 0.3, start: first ? Math.floor(rand(0, 180)) : 0 }); if (first) p.A.an.fresh = true; }
  p.dt -= dt; if (p.dt < 0) { p.eye = !p.eye; p.dt = p.eye ? rand(3, 7) : rand(0.8, 2.2); } p.A.look = p.eye ? ball.pos : null; stepActor(p, dt); if (!p.fg) { p.fg = true; fgAdd(p); }
}
// ---- 轉播台：主播明峰（中）、來賓阿翔（左）、球評雅琪（右）；西裝外套、耳機麥克風。講話的人比手勢、點頭，其他人轉頭看他或看球，好球一起叫 ----
const crew = [
  ['ca2', 'C', -0.98, null],
  ['ca1', 'A', 0, null],
  ['ca3', 'D', 0.98, null, { style: params.get('hair') || 'queen', base: 0x1a1310, tip: 0x33231a, ribbon: 0x17171b, fit: params.get('hfit') ? JSON.parse(params.get('hfit')) : {} }],   // 雅琪：模型是光頭，頭髮另外長（會飄）
].map(([m, v, x, wear, hair]) => { const p = makeStaff(m, x, -(HZ + 2.42), 0, { kind: 'caster', v, wear, hairDo: hair, pri: 0x202228, trim: 0x202228 }); p.eye = V3(); p.gz = 0; p.ph = rand(0, 9); return p; });
function mergeGeo(L) { const pos = [], nor = [], ix = []; let b = 0; for (const g of L) { pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); ix.push(...[...g.index.array].map(i => i + b)); b += g.attributes.position.count; } const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); r.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); r.setIndex(ix); return r; }
// 轉播台、記錄台的椅子：照每個人坐下來的高度放
function deskChairs() {
  const L = [...crew, ...desk]; if (deskChairs.done || L.some(p => !p.A || !p.amb) || crew.some(p => !p.deskFit)) return; deskChairs.done = true;
  const seat = mergeGeo([new THREE.BoxGeometry(0.46, 0.07, 0.48).translate(0, 0, -0.05), new THREE.BoxGeometry(0.44, 0.36, 0.04).translate(0, 0.32, -0.315), new THREE.BoxGeometry(0.06, 0.20, 0.03).translate(0, 0.06, -0.30)]), post = mergeGeo([new THREE.CylinderGeometry(0.028, 0.028, 1, 12).translate(0, 0.5, 0)]), base = mergeGeo([new THREE.CylinderGeometry(0.20, 0.23, 0.035, 20).translate(0, 0.018, 0)]), mt = new THREE.MeshStandardMaterial({ color: 0x1c1e25, roughness: 0.75 }), o = new THREE.Object3D();
  for (const [g, k] of [[seat, 0], [post, 1], [base, 2]]) { const m = new THREE.InstancedMesh(g, mt, L.length); L.forEach((p, i) => { const P = p.A.body.P, top = P[1] - 0.125 * p.A.k; o.position.set(P[0], k ? 0 : top - 0.035, P[2] - 0.02); o.scale.set(1, k === 1 ? top - 0.05 : 1, 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.layers.enable(1); m.layers.enable(3); scene.add(m); stage.fg.push(m); }
}
// 第一次坐定後照著坐姿裁衣服（只做一次）
function dress(p) {
  if (!p.wear) { p.dressed = true; fgAdd(p); return; }   // Meshy 直接生成的西裝：不用另外裁
  const b = p.A.body, s = tailor(CH[p.model], p.wear, b, p.home), m = new THREE.SkinnedMesh(s.geo, s.mat); m.bind(b.sk, new THREE.Matrix4()); m.bindMode = 'detached'; m.frustumCulled = false; m.boundingSphere = new THREE.Sphere(V3(), 1e5); m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = true; m.layers.enable(1); b.group.add(m);
  b.m0.geometry = trimBody(b.m0.geometry, s.hide, s.over); b.m1.geometry = trimBody(b.m1.geometry, s.hide, s.over); if (b.m3) b.m3.geometry = trimBody(b.m3.geometry, s.hide, s.over); p.dressed = m; p.fit = s; fgAdd(p);
}
// 轉播台近景的前景：主播、記錄台人員、耳機
function fgAdd(p) { for (const m of p.A.body.group.children) m.layers.enable(3); if (!stage.fg.includes(p.A.body.group)) stage.fg.push(p.A.body.group); if (p.set && !stage.fg.includes(p.set)) stage.fg.push(p.set); }
const headOf = (p, o) => { const P = p.A.body.P, k = BN.Head * 3; return o.set(P[k], P[k + 1] + 0.08, P[k + 2]); }, _hd = V3();
const TKG = { A: ['tkA', 'tkC', 'tkB', 'tkD', 'tkF'], C: ['tkB', 'tkE', 'tkA', 'tkD', 'tkC'], D: ['tkG', 'tkA', 'tkC', 'tkF', 'tkB'] }, seatY = (p, n) => 0.835 - (0.127 + (db.by[n].sit || 0.6)) * p.A.k;   // 坐高：手腕剛好在桌面上
// 每個人手長、身材不同：坐定後量一次兩隻手（手掌＋手指）最低的地方，把坐高調到「手剛好放在稿紙上」——不插進桌子、也不懸空
const DESK_TOP = 0.808, HANDB = [[BN.LHand, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33], [BN.RHand, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43]];
function handLow(p) { const b = p.A.body, c = b.c, g = c.geo0, P = g.attributes.position.array, J = g.attributes.skinIndex.array, W = g.attributes.skinWeight.array, M = b.sk.data;
  if (!c.handV) { c.handV = []; for (let i = 0; i < P.length / 3; i++) { let w = 0, t = 0; for (let q = 0; q < 4; q++) { t += W[i * 4 + q]; if (HANDB[0].includes(J[i * 4 + q]) || HANDB[1].includes(J[i * 4 + q])) w += W[i * 4 + q]; } if (w > 0.6 * t) c.handV.push(i); } }
  let lo = 9; for (const i of c.handV) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; let wy = 0, ws = 0; for (let q = 0; q < 4; q++) { const w = W[i * 4 + q]; if (!w) continue; const o = J[i * 4 + q] * 16; wy += w * (M[o + 1] * x + M[o + 5] * y + M[o + 9] * z + M[o + 13]); ws += w; } if (ws > 0 && wy / ws < lo) lo = wy / ws; } return lo; }
function deskFit(p) { const lo = handLow(p); p.deskFit = true; if (!(lo > 0.6 && lo < 1)) return; const dy = clamp(DESK_TOP + 0.002 - lo, -0.035, 0.035); p.deskDy = (p.deskDy || 0) + dy; p.A.an.hipY += dy; }
function updateCaster(p, dt) {
  const s = speaking(p.v), kind = s ? s.key[0] === 'T' && s.key[1] === 'y' ? 'yell' : s.key[0] === 'T' && s.key[1] === 'b' ? 'back' : 'talk' : '', on = kind === 'talk' && s.dur > 0.6, show = S.boothOn || ['timeout', 'break', 'over', 'intro'].includes(S.phase), an = p.A.an;
  if (!ambOn(p)) { const first = !p.amb; seq(p, 'dSit', { hipY: seatY(p, 'dSit') + (p.deskDy || 0), tgt: { x: p.home.x, z: p.home.z - 0.1, yaw: 0 }, hl: 0.3, start: first ? Math.floor(rand(0, 150)) : 0 }); if (first) an.fresh = true; }
  if (s && s !== p.said) { p.said = s; p.gt = kind === 'talk' ? rand(0.05, 0.4) : 0; if (kind === 'yell' && !(an.ov && an.ov.name === 'tkY')) gesture(p, p.v === 'D' || Math.random() < 0.3 ? 'tkH' : 'tkY'); else if (LAUGH.test(VTXT[s.key] || (TD.B[p.v] || [])[+s.key.slice(3)] || '') && !an.ov) gesture(p, 'tkL'); }
  if (on && !an.ov && (p.gt -= dt) < 0 && s.end - CA.t > 0.7) { const g = pick(TKG[p.v].filter(x => x !== p.lg)); p.lg = g; gesture(p, g); if (an.ov) an.ov.rate = rand(0.92, 1.15); p.gt = rand(0.15, 1.1); }
  p.gz -= dt; const other = crew.filter(q => q !== p && q.A && speaking(q.v) && speaking(q.v).dur > 0.7)[0], act = on ? 'me' : other ? other.v : ''; if (p.gz < 0 || act !== p.act) { p.act = act; p.gz = rand(1.1, 2.8); const r = Math.random(); p.at = show ? on ? (r < 0.5 ? 'cam' : pick(crew.filter(q => q !== p))) : other && r < 0.82 ? other : 'cam' : on ? (r < 0.72 ? 'ball' : pick(crew.filter(q => q !== p))) : other && r < 0.4 ? other : 'ball'; }
  const L = p.eye, t = p.at; if (t === 'cam') _hd.set(p.pos.x * 0.35, 1.36, -(HZ - 3)); else if (t && t.A) headOf(t, _hd); else _hd.copy(ball.pos).setY(clamp(ball.pos.y, 0.6, 4)); p.ph += dt; if (on || kind === 'back') _hd.y += (Math.sin(p.ph * (on ? 5.6 : 9)) * 0.5 + Math.sin(p.ph * 2.3) * 0.7) * 0.05 * Math.max(1, Math.abs(_hd.z - p.pos.z) * 0.8); if (L.lengthSq() < 1e-6) L.copy(_hd); L.lerp(_hd, 1 - Math.exp(-dt * 7)); p.A.look = L; stepActor(p, dt); if (!p.dressed && !an.ov) dress(p);
  if (p.dressed && !p.deskFit && !an.ov && p.A.body.group.visible) { p.sitT = (p.sitT || 0) + dt; if (p.sitT > 0.9) deskFit(p); } else if (!p.deskFit) p.sitT = 0;
}
let danceNo = 0; const DANCE = ['kRout1', 'dn1', 'kRout2', 'dn6', 'dn2', 'dn3'];
const extras = {
  // 節間表演結束、畫面切回比賽：啦啦隊和吉祥物直接回到底線外。用走的離場的話，新的一節都開打了人還在場上，發球的人會跟吉祥物疊在一起
  clear() { for (const d of [...dancers, mascot]) { if (!d || !d.A || d.hidden) continue; amb(d, null); if (d.A.an.act) d.A.an.endAct(); d.ch = null; d.big = null; setPos(d, d.home.x, d.home.z, d.homeYaw); } this.go = this.was = false; this.cut = true; },
  cheerT: 0, cheer(big) { this.cheerT = big ? 4 : 2; this.big = big; if (big && mascot.A) mascot.big = Math.random() < 0.5 ? 'flip' : 'cheer1'; },
  update(dt, show) {
    if (globalThis.LITE) return;
    this.cheerT -= dt; if (show && !this.was) { danceNo = (danceNo + 1) % DANCE.length; this.showT = this.camT = 0; } this.was = show; this.showT = (this.showT || 0) + dt; if (show && !(S.phase === 'timeout' && S.showT > 0)) this.camT += dt; this.n = (this.n || 0) + 1;
    const inPlace = dancers.every(d => !d.A || hyp(d.pos.x - d.spot.x, d.pos.z - d.spot.z) < 0.5) || this.showT > 7, def = S.phase === 'live' && S.poss === 1 && S.fc && (S.clutch || S.quarter >= 4); if (!show) this.go = false; else if (inPlace && !this.go) { this.go = true; for (const d of dancers) d.amb = null; }
    // 一支跳完接下一支，不會一直重複同一段
    if (show && this.go) { const d = dancers.find(q => q.A && !q.hidden && ambOn(q)); if (d && d.A.an.f > d.A.an.act.to - 4) danceNo = (danceNo + 1) % DANCE.length; }
    const mus = !!(show && this.go && !S.paused); if (mus !== !!this.mus) { this.mus = mus; sfx.dance(mus); }
    dancers.forEach((d, i) => { if (!d.A || d.hidden) return; const tg = show ? d.spot : d.home, far = hyp(d.pos.x - tg.x, d.pos.z - tg.z), ch = this.cheerT > 0 ? (this.big ? 'kJump' : 'kShake') : def ? 'kDef' : null;
      // A sideline routine can end a metre away from its home mark.
      // Return while the ball is being collected, before the thrower
      // has to back around someone standing in the inbound space.
      const mark=!show && S.phase==='inbound' && S.ib?.stance;
      const crowded=mark && hyp(d.pos.x-mark.x,d.pos.z-mark.z)<1.18 &&
        hyp(tg.x-mark.x,tg.z-mark.z)>1.1;
      if (show && this.go) amb(d, DANCE[danceNo], { from0: true, sync: true }); else if (far > (d.amb && !crowded ? 1.6 : 0.3)) { amb(d, null); walkTo(d, tg.x, tg.z, far > 3 ? 4.0 : 1.7, show ? 0 : d.homeYaw, true); d.A.setMode('free'); }
      else if (ch && d.ch !== ch) { d.ch = ch; seq(d, ch, { start: ch === 'kJump' ? 4 : ch === 'kShake' ? 8 : 0, sync: true }); } else if (!ambOn(d) || (!ch && d.ch)) { d.ch = ch; seq(d, ch || (Math.random() < 0.75 ? 'kIdle' : 'kShake'), { start: ch ? 4 : Math.floor(rand(0, 40)) }); }
      d.A.look = d.amb && (d.amb.startsWith('dn') || d.amb.startsWith('kR')) ? null : ball.pos; const n = this.cut ? 2 : show ? 1 : beat(d, this.n + i, 2); if (n) { stepActor(d, dt * n); if (d.amb && !show && far < 0.5) turnTo(d, d.homeYaw, dt * n); if (d.amb && show) turnTo(d, 0, dt); } });
    this.cut = false;   // 平常啦啦隊一人隔一格算一次；剛換位置的那一格每個人都要算，不然有一半的人在原地多留一格
    const m = mascot; if (m.A && !m.hidden) { const tg = show ? m.spot : m.home, far = hyp(m.pos.x - tg.x, m.pos.z - tg.z); m.wT = (m.wT || 0) - dt;
      if (far > (m.amb ? 1.6 : 0.3)) { amb(m, null); walkTo(m, tg.x, tg.z, far > 3 ? 3.2 : 1.5, show ? 0 : m.homeYaw, true); m.A.setMode('free'); m.big = null; } else if (m.big) { amb(m, m.big, { from0: true }); if (m.A.an.act && m.A.an.f > m.A.an.act.to - 2) m.big = null; } else { if (m.wT < 0) { m.wT = rand(5, 9); m.cur = show ? pick(['fun', 'cheer4', 'flip', 'flex']) : pick(['wave', 'id1', 'cheer5', 'id2', 'fun']); m.new = true; } amb(m, m.cur || 'wave', { from0: true }); }
      m.A.look = ball.pos; stepActor(m, dt); if (m.amb && far < 1.5) turnTo(m, show ? 0 : m.homeYaw, dt); }
    coaches.forEach((c, i) => { const n = c.A && !c.hidden ? beat(c, this.n + i, 2) : 0; if (n) updateCoach(c, i, dt * n); }); if (!show) sideBodies(dt);
    photogs.forEach((p, i) => { const n = p.A && !p.hidden ? beat(p, this.n + i, 3) : 0; if (n) updatePhoto(p, dt * n); }); desk.forEach((p, i) => { const n = p.A && !p.hidden ? beat(p, this.n + i, 4) : 0; if (n) updateDesk(p, dt * n); }); if (!deskChairs.done && this.n > 1) deskChairs(); crew.forEach((p, i) => { if (!p.A || p.hidden) return; const n = S.boothOn ? 1 : beat(p, this.n + i, 3); if (n) updateCaster(p, dt * n); });
  } };

// ---- 手上的道具：彩球（金屬光澤的細條紮成一團）、教練的戰術板 ----
const PROPS = (() => {
  const pos = [], col = [], idx = [], N = 110, R = 0.195, u = V3(), v = V3(), w = V3(); let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + 0.5) / N, a = i * 2.39996, r = Math.sqrt(1 - y * y); u.set(Math.cos(a) * r, y, Math.sin(a) * r); v.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(u).normalize(); w.crossVectors(u, v); const L = R * (0.72 + rnd() * 0.4), wd = 0.011, b = rnd() * 0.05 - 0.025, c = i % 3 === 0 ? 1 : 0, o = pos.length / 3; for (const [t, k] of [[0.08, 0.5], [0.6, 1], [1, 0.55]]) for (const s of [-1, 1]) { pos.push(u.x * L * t + v.x * wd * k * s + w.x * b * t * t, u.y * L * t + v.y * wd * k * s + w.y * b * t * t - 0.03 * t * t, u.z * L * t + v.z * wd * k * s + w.z * b * t * t); col.push(c, c, c); } idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4, o + 3, o + 5, o + 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aw', new THREE.Float32BufferAttribute(col.filter((_, i) => i % 3 === 0), 1)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: 0xd8202a, roughness: 0.34, metalness: 0.35, side: THREE.DoubleSide }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aw; varying float vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = aw;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vW;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(.92), vW);'); };
  const pom = new THREE.InstancedMesh(g, m, 12); pom.frustumCulled = false; pom.castShadow = true; pom.layers.enable(1); scene.add(pom);
  const cv = document.createElement('canvas'); cv.width = 96; cv.height = 128; const q = cv.getContext('2d'); q.fillStyle = '#f4f1e6'; q.fillRect(0, 0, 96, 128); q.strokeStyle = '#b5482c'; q.lineWidth = 2; q.strokeRect(6, 12, 84, 110); q.strokeRect(34, 12, 28, 40); q.beginPath(); q.arc(48, 52, 14, 0, Math.PI); q.stroke(); q.beginPath(); q.arc(48, 18, 36, 0.1, Math.PI - 0.1); q.stroke(); q.strokeStyle = '#1b3fa8'; q.lineWidth = 2.5; q.beginPath(); q.moveTo(20, 92); q.quadraticCurveTo(40, 66, 70, 78); q.lineTo(62, 40); q.stroke(); q.fillStyle = '#1b3fa8'; for (const [x, y] of [[20, 96], [74, 82], [58, 34], [30, 40], [82, 30]]) { q.beginPath(); q.arc(x, y, 3.6, 0, 7); q.fill(); } q.fillStyle = '#555'; q.fillRect(34, 0, 28, 9);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const back = new THREE.MeshStandardMaterial({ color: 0x4a3526, roughness: 0.8 }), front = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 }), bg = new THREE.BoxGeometry(0.235, 0.315, 0.008), board = coaches.map(() => { const b = new THREE.Mesh(bg, [back, back, back, back, front, back]); b.visible = false; b.castShadow = true; b.layers.enable(1); scene.add(b); return b; });
  // 相機（機身＋鏡頭＋遮光罩）與閃光
  const parts = [new THREE.BoxGeometry(0.15, 0.105, 0.07), new THREE.BoxGeometry(0.06, 0.03, 0.05).translate(0, 0.066, 0), new THREE.CylinderGeometry(0.041, 0.041, 0.15, 14).rotateX(Math.PI / 2).translate(0, -0.004, 0.105), new THREE.CylinderGeometry(0.054, 0.044, 0.055, 14, 1, true).rotateX(-Math.PI / 2).translate(0, -0.004, 0.2)], cp = [], cn = [], ci = []; let o0 = 0; for (const q2 of parts) { cp.push(...q2.attributes.position.array); cn.push(...q2.attributes.normal.array); ci.push(...[...q2.index.array].map(i => i + o0)); o0 += q2.attributes.position.count; }
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); cg.setAttribute('normal', new THREE.Float32BufferAttribute(cn, 3)); cg.setIndex(ci); const cam = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ color: 0x1a1b1f, roughness: 0.42, metalness: 0.25, side: THREE.DoubleSide }), 4); cam.frustumCulled = false; cam.castShadow = true; cam.layers.enable(1); scene.add(cam);
  const fc = document.createElement('canvas'); fc.width = fc.height = 64; const fq = fc.getContext('2d'), gr = fq.createRadialGradient(32, 32, 1, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.12, 'rgba(235,243,255,.9)'); gr.addColorStop(0.35, 'rgba(170,200,255,.25)'); gr.addColorStop(1, 'rgba(120,160,255,0)'); fq.fillStyle = gr; fq.fillRect(0, 0, 64, 64); const ft = new THREE.CanvasTexture(fc); ft.colorSpace = THREE.SRGBColorSpace;
  const flash = photogs.map(() => { const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: ft, color: new THREE.Color(3, 3.1, 3.4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); f.scale.setScalar(1.5); f.visible = false; f.layers.enable(1); scene.add(f); return f; });
  const headMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.12 });   // 耳機：每位主播量頭各做一副（attachStaff）
  return { pom, pomMat: m, board, cam, flash, headMat };
})();
// 主播的耳機：量這個人的頭（含頭髮）做一副，掛在頭上
function wearHeadset(p) { const c = p.A.body.c, m = new THREE.Mesh(makeHeadset(headDims(c, p.hair)), PROPS.headMat); m.frustumCulled = false; m.castShadow = true; m.matrixAutoUpdate = false; m.visible = false; m.layers.enable(1); m.layers.enable(3); scene.add(m); p.set = m; p.setJ = V3(c.jp[BN.Head * 3], c.jp[BN.Head * 3 + 1], c.jp[BN.Head * 3 + 2]); }
const _pm = new THREE.Matrix4(), _pq = new THREE.Quaternion(), _pq2 = new THREE.Quaternion(), _ps = V3(1, 1, 1), _pv = V3(), _px = V3(), _py = V3(), _pz = V3(), _ph = new Float32Array(3);
const HAIR_FILES = () => [...new Set(staff.filter(p => p.hairDo).map(p => p.hairDo.style))];
// 頭髮每一格都要算（頭一動，髮尾慢半拍跟上）；看不到的人不算
function updateHair(dt) { for (const p of [...staff, ...roster[0], ...roster[1]]) if (p.hair && p.A) { const on = p.A.body.group.visible; if (on && dt > 0) p.hair.update(dt); else if (!on && p.hair.on) p.hair.still(); p.hair.on = on; } }
function updateProps() {
  dancers.forEach((d, i) => { for (let h = 0; h < 2; h++) { const on = d.A && d.A.body.group.visible; if (on) { const b = d.A.body, k = (h ? BN.RHand : BN.LHand) * 4; d.A.palm(h, _ph); _pv.set(_ph[0], _ph[1], _ph[2]); _pq.set(b.D[k], b.D[k + 1], b.D[k + 2], b.D[k + 3]); _ps.setScalar(1); } else _ps.setScalar(0); PROPS.pom.setMatrixAt(i * 2 + h, _pm.compose(_pv, _pq, _ps)); } }); PROPS.pom.instanceMatrix.needsUpdate = true; _ps.setScalar(1);
  photogs.forEach((p, i) => { const on = !!(p.A && p.A.body.group.visible), C = p.cam; if (on) { _pz.copy(C.d); _px.set(C.d.z, 0, -C.d.x).normalize(); _py.crossVectors(_pz, _px); _pq.setFromRotationMatrix(_pm.makeBasis(_px, _py, _pz)); _ps.setScalar(1); } else _ps.setScalar(0); PROPS.cam.setMatrixAt(i, _pm.compose(C.p, _pq, _ps)); const f = PROPS.flash[i]; if (p.flash && on) { f.visible = true; p.shown = 3; p.flash = 0; f.position.copy(C.p); f.position.y += 0.1; } else if (f.visible && --p.shown <= 0) f.visible = false; }); PROPS.cam.instanceMatrix.needsUpdate = true; _ps.setScalar(1);
  for (const p of crew) { if (!p.set) continue; const on = !!(p.A.body.group.visible && p.dressed); p.set.visible = on; if (!on) continue; const b = p.A.body, k = BN.Head * 4, Ai = b.c.Ai; _pq.set(b.D[k], b.D[k + 1], b.D[k + 2], b.D[k + 3]).multiply(_pq2.set(Ai[k], Ai[k + 1], Ai[k + 2], Ai[k + 3])); _pv.set(b.P[BN.Head * 3], b.P[BN.Head * 3 + 1], b.P[BN.Head * 3 + 2]); _ps.setScalar(1); p.set.matrix.compose(_pv, _pq, _ps); p.set.matrixWorldNeedsUpdate = true; }
  coaches.forEach((c, i) => { const m = PROPS.board[i]; m.visible = !!(c.A && c.A.body.group.visible && c.amb === 'cBoard'); if (!m.visible) return; const P = c.A.body.P, hd = BN.Head * 3, y = c.facing; c.A.palm(0, _ph); _pv.set(_ph[0] - Math.cos(y) * 0.07 + Math.sin(y) * 0.04, _ph[1] + 0.05, _ph[2] + Math.sin(y) * 0.07 + Math.cos(y) * 0.04); _pz.set(P[hd] - _pv.x, P[hd + 1] + 0.05 - _pv.y, P[hd + 2] - _pv.z).normalize(); _px.set(-Math.cos(y), 0, Math.sin(y)); _py.crossVectors(_pz, _px).normalize(); _px.crossVectors(_py, _pz); m.quaternion.setFromRotationMatrix(_pm.makeBasis(_px, _py, _pz)); m.position.copy(_pv); });
}

// ================= 表情 =================
// 每個人平常有自己的神情（個性），場上發生事情時換表情：出手專注、灌籃怒吼、沒進懊惱、被吹哨傻眼、被撞痛、累了喘……；眨眼、眼神、喘氣一直都在動（face.js）
import VMAP from './vismap.json';
import {cueScoreFaces,applyScoreFace} from './reaction-face.js';
const VCH = {}; for (const k in VMAP) for (const c of VMAP[k]) VCH[c] = k;
const mouthOf = t => { let s = ''; for (const c of t) if (VCH[c]) s += VCH[c]; else if (/[a-zA-Z0-9]/.test(c)) s += 'e'; else if (/[，。！？、：…]/.test(c)) s += 'm'; return s || 'e'; };   // 台詞 → 嘴型
const TEMPER = {
  hot: { score: ['roar', 'yell', 'scream', 'rage', 'holler', 'evil'], miss: ['angry', 'frust', 'yell', 'rage', 'holdIn', 'snarl'], def: ['fierce', 'grit', 'glare', 'snarl', 'stare', 'resolve'], idle: ['fierce', 'stern', 'press', 'chinUp', 'stare', 'resolve', 'exhale', 'sneer'], foul: ['yell', 'protest', 'angry', 'rage', 'disgust', 'eyeRoll', 'sneer'] },
  joker: { score: ['laugh', 'tease', 'wink', 'grin', 'tongueOut', 'tongueWink', 'cackle', 'winkL', 'browUp'], miss: ['oops', 'laugh', 'huh', 'awkward', 'tongueBite', 'giggle'], def: ['smirk', 'tease', 'focus', 'evil', 'tongueBite', 'chew'], idle: ['smile', 'smirk', 'tongue', 'chew', 'halfL', 'sideL', 'lick', 'browUp', 'giggle'], foul: ['laugh', 'huh', 'oops', 'doubt', 'awkward', 'blink2', 'ooh'] },
  cool: { score: ['cool', 'smirk', 'proud', 'nod', 'smug', 'halfL', 'chinUp'], miss: ['cool', 'think', 'press', 'meh', 'exhale', 'tsk'], def: ['cool', 'focus', 'glare', 'stare', 'squint', 'chew'], idle: ['cool', 'calm', 'bored', 'chew', 'smug', 'sideEye', 'squint', 'hmm', 'lick'], foul: ['huh', 'cool', 'think', 'doubt', 'eyeRoll', 'meh', 'sideEye'] },
  heart: { score: ['joy', 'scream', 'laugh', 'cry', 'beam', 'moved', 'heaven'], miss: ['regret', 'sad', 'disbelief', 'holdIn', 'quiver', 'heaven'], def: ['shout', 'focus', 'worry', 'resolve', 'holler', 'chant'], idle: ['soft', 'awe', 'smile', 'content', 'exhale', 'humble', 'moved', 'mutter'], foul: ['disbelief', 'worry', 'protest', 'plead', 'panic', 'gasp', 'blink2'] },
  iron: { score: ['nod', 'proud', 'fierce', 'resolve', 'chinUp', 'snarl'], miss: ['press', 'stern', 'sigh', 'resolve', 'exhale', 'grimace'], def: ['stern', 'glare', 'grit', 'stare', 'resolve', 'grimace'], idle: ['stern', 'calm', 'focus', 'resolve', 'hmm', 'exhale', 'squint', 'seal'], foul: ['stern', 'glare', 'sigh', 'meh', 'doubt', 'suspect', 'tsk'] },
  young: { score: ['wow', 'joy', 'grin', 'scream', 'beam', 'gasp', 'tongueOut'], miss: ['oops', 'worry', 'bite', 'pout', 'grimace', 'awkward', 'gulp'], def: ['awe', 'worry', 'focus', 'grit', 'gulp', 'tongueBite'], idle: ['awe', 'calm', 'bite', 'shy', 'gulp', 'lick', 'pout', 'sniff', 'sideR'], foul: ['shock', 'disbelief', 'oops', 'panic', 'gasp', 'plead', 'pout'] },
};
// uid → [個性, 招牌表情, 出手時的表情]
const FACEOF = { ...{ 3: ['cool', 'cool', 'aim'], 11: ['joker', 'smirk', 'tongue'], 7: ['hot', 'roar', 'grit'], 23: ['hot', 'fierce', 'aim2'], 34: ['iron', 'glare', 'press'], 0: ['joker', 'tongue', 'aim'], 8: ['iron', 'stern', 'aim2'], 15: ['heart', 'joy', 'aim'], 20: ['cool', 'proud', 'press'], 42: ['heart', 'laugh', 'bite'] },
  ...{ 101: ['joker', 'wink', 'tongue'], 105: ['iron', 'press', 'aim2'], 109: ['hot', 'scream', 'grit'], 121: ['cool', 'nod', 'aim'], 133: ['hot', 'grit', 'bite'], 102: ['young', 'awe', 'aim'], 110: ['joker', 'kiss', 'aim'], 114: ['heart', 'grin', 'press'], 125: ['young', 'smile', 'aim2'], 150: ['iron', 'angry', 'puff'] },
  ...{ 204: ['cool', 'calm', 'aim'], 230: ['cool', 'smirk', 'aim2'], 206: ['iron', 'proud', 'press'], 212: ['joker', 'grin', 'tongue'], 255: ['iron', 'stern', 'puff'], 213: ['young', 'joy', 'bite'], 217: ['young', 'shy', 'aim'], 224: ['hot', 'fierce', 'grit'], 231: ['iron', 'resolve', 'aim2'], 244: ['heart', 'laugh', 'bite'] },
  ...{ 302: ['cool', 'think', 'aim2'], 322: ['hot', 'shout', 'aim'], 316: ['iron', 'stern', 'grit'], 332: ['heart', 'soft', 'press'], 345: ['iron', 'cold', 'seal'], 301: ['joker', 'tongueOut', 'tongue'], 319: ['cool', 'content', 'aim'], 327: ['hot', 'resolve', 'grit'], 335: ['joker', 'mutter', 'bite'], 352: ['heart', 'pout', 'puff'] },
  ...{ 412: ['heart', 'relief', 'aim'], 477: ['cool', 'chinUp', 'aim2'], 433: ['joker', 'cackle', 'tongue'], 440: ['cool', 'hmm', 'aim'], 499: ['iron', 'stare', 'seal'], 403: ['joker', 'evil', 'tongueBite'], 428: ['young', 'browUp', 'aim'], 421: ['hot', 'grit', 'strain'], 441: ['iron', 'squint', 'press'], 466: ['heart', 'beam', 'puff'] },
  ...{ 505: ['heart', 'joy', 'aim'], 511: ['cool', 'doze', 'halfL'], 525: ['iron', 'focus', 'aim2'], 544: ['heart', 'laugh', 'bite'], 588: ['young', 'shy', 'gulp'], 507: ['young', 'wow', 'tongue'], 520: ['joker', 'smile', 'tongueOut'], 529: ['cool', 'content', 'squint'], 536: ['heart', 'moved', 'puff'], 554: ['iron', 'glare', 'grit'] } };
const CEFACE = { 3: 'cool', 11: 'smirk', 7: 'roar', 23: 'yell', 34: 'tease', 0: 'laugh', 8: 'proud', 15: 'huh', 20: 'nod', 42: 'scream', 101: 'kiss', 105: 'fierce', 109: 'tease', 121: 'grin', 133: 'roar', 102: 'laugh', 110: 'blow', 114: 'kiss', 125: 'fierce', 150: 'joy',
  204: 'content', 230: 'smug', 206: 'resolve', 212: 'grin', 255: 'soft', 213: 'laugh', 217: 'winkL', 224: 'scream', 231: 'nod', 244: 'kiss',
  302: 'smirk', 322: 'holler', 316: 'stern', 332: 'moved', 345: 'cold', 301: 'tongueOut', 319: 'content', 327: 'shout', 335: 'mutter', 352: 'pout',
  412: 'soft', 477: 'smug', 433: 'cackle', 440: 'hmm', 499: 'stare', 403: 'evil', 428: 'chinUp', 421: 'grit', 441: 'squint', 466: 'beam', 505: 'grin', 511: 'yawn', 525: 'focus', 544: 'content', 588: 'shy', 507: 'wow', 520: 'winkL', 529: 'squint', 536: 'giggle', 554: 'strain' };   // 招牌慶祝動作配的表情
const temper = p => TEMPER[p.fc ? p.fc[0] : 'cool'];
function emo(p, name, sec = 1.4, pri = 2, wait = 0) { if (!p || !p.face) return; if (wait > 0) (p.emq = p.emq || []).push([wait, name, sec, pri]); else p.face.play(Array.isArray(name) ? pick(name) : name, sec, pri); }
const benchOf = t => roster[t].filter(p => !p.onCourt && p.face);
// 場上發生的事 → 大家的反應
function faceEvent(k, p, o = {}) {
  onCourtEvent(k,p,o);
  if(k==='score')cueScoreFaces(p,o,S);
  langEvent(k, p, o);
  reactToPlay(roster,k,p,o);
  if (k === 'score') { const T = o.team; if (p) { const n = p.A && p.A.an.ov && /^ce(\d+)/.exec(p.A.an.ov.name || ''); emo(p, n && CEFACE[n[1]] || temper(p).score, rand(1.8, 2.6), 3, 0.12); } for (const q of teams[T]) if (q !== p && Math.random() < 0.55) emo(q, pick(['smile', 'joy', 'shout', 'nod', 'grin']), rand(1, 1.8), 2, rand(0.1, 0.6)); for (const q of teams[1 - T]) if (Math.random() < 0.6) emo(q, pick(temper(q).miss.concat('press', 'sigh')), rand(1, 1.8), 1, rand(0.2, 0.8)); for (const q of benchOf(T)) emo(q, o.big ? pick(['scream', 'wow', 'laugh', 'joy', 'roar']) : pick(['smile', 'joy', 'grin', 'shout']), rand(1.2, 2.6), 2, rand(0, 0.4)); for (const q of benchOf(1 - T)) emo(q, pick(['press', 'sigh', 'worry', 'disbelief', 'bored']), rand(1, 2), 1, rand(0.2, 0.7)); emo(coaches[T], pick(['nod', 'joy', 'shout', 'proud']), 1.6, 2, 0.2); emo(coaches[1 - T], pick(['yell', 'frust', 'worry', 'disbelief', 'glare']), 1.8, 2, 0.3); for (const d of dancers) emo(d, pick(['joy', 'laugh', 'grin', 'scream']), rand(1.2, 2.4), 2, rand(0, 0.4)); }
  else if (k === 'miss') { emo(p, temper(p).miss, rand(1, 1.7), 2, 0.05); }
  else if (k === 'block') { emo(p, pick(['roar', 'yell', 'glare', 'tease', 'fierce']), rand(1.4, 2.2), 3, 0.08); emo(o.on, pick(['shock', 'disbelief', 'frust', 'gasp', 'blink2', 'grimace']), 1.3, 3); for (const q of benchOf(p.team)) emo(q, pick(['wow', 'scream', 'laugh', 'roar']), rand(1.4, 2.4), 2, rand(0, 0.3)); }
  else if (k === 'steal') { emo(p, pick(['grin', 'fierce', 'smirk']), 1.3, 2); emo(o.on, pick(['oops', 'shock', 'frust']), 1.3, 2); }
  else if (k === 'foul') { emo(p, temper(p).foul, rand(1.6, 2.6), 3, 0.15); if (o.on) { emo(o.on, pick(['pain', 'ouch', 'strain', 'wince', 'winceL', 'holdIn', 'grimace']), 0.8, 3); emo(o.on, pick(['grit', 'glare', 'smirk', 'protest']), 1.4, 2, 0.72); } emo(coaches[p.team], pick(['protest', 'yell', 'disbelief', 'angry']), 2.2, 2, 0.4); CU.q.length = 0; if (o.ft) { const r = Math.random(); closeup(r < 0.55 ? o.on : p, 1.9, 0.55); closeup(r < 0.55 ? (Math.random() < 0.6 ? p : coaches[p.team]) : o.on, 1.7, 0.02); } else if (Math.random() < 0.4 && !S.clutch) closeup(Math.random() < 0.6 ? p : o.on, 0.95, 0.35); }
  else if (k === 'viol') { emo(p, pick(['disbelief', 'oops', 'huh', 'frust']), 1.8, 3, 0.1); CU.q.length = 0; if (Math.random() < 0.45 && !S.clutch) closeup(p, 0.95, 0.35); }
  else if (k === 'ft') { emo(p, o.made ? pick(['nod', 'cool', 'blow', 'proud']) : pick(temper(p).miss.concat('blow')), 1.3, 2, 0.05); if (S.phase === 'ft' && Math.random() < 0.6) { CU.q.length = 0; closeup(p, 1.25, 0.2); } }
  else if (k === 'end') { for (const t of [0, 1]) for (const q of roster[t]) emo(q, t === o.win ? pick(['joy', 'laugh', 'scream', 'roar', 'moved', 'grin', 'beam', 'cackle', 'heaven', 'tongueOut']) : pick(['sad', 'regret', 'sigh', 'quiver', 'cry', 'disbelief', 'holdIn', 'humble', 'heaven']), 9, 4, rand(0, 0.8)); }
}
// 平常的表情：看他正在做什麼
function faceMood(p, dt) {
  const F = p.face, a = p.action, live = S.phase === 'live', T = temper(p), sp = speedOf(p); p.fmT = (p.fmT || 0) - dt; let b = null; F.breath = S.phase === 'title' ? 0 : clamp((0.72 - (p.sta ?? 1)) * 1.7, 0, 1) * (p.onCourt ? 1 : 0.3); const ov = p.A.an.ov && p.A.an.ov.name || '';
  b=F.actionExpression(p,ball.holder,a==='layup' && !p.released && nearestOpp(p)[1]<1.1);
  if(!b){
    if (ov.startsWith('sg')) b = 'call'; else if (S.phase === 'ft' && S.ft && S.ft.shooter === p) b = S.ft.stage === 'between' ? 'blow' : 'focus'; else if (S.phase === 'title' || p.intro) b = p.fc ? p.fc[1] : 'calm';
  }
  if (b) { F.base = b; F.amt = 1; p.fmT = 0; return; } if (p.fmT > 0) return; p.fmT = rand(1.6, 4.2); F.amt = rand(0.75, 1);
  if (!p.onCourt) F.base = S.phase === 'timeout' ? pick(['focus', 'nod', 'stern', 'calm']) : pick(['calm', 'soft', 'smile', 'focus', 'think', 'awe', 'laugh', 'worry', 'nod', 'chew', 'mutter', 'yawn', 'hmm', 'giggle', 'sideEye', 'lick', 'content', 'chant', 'bite', 'eyeRoll']); else if (live && ball.holder === p) F.base = p.drib ? pick(sp > 3.4 ? ['focus', 'run', 'fierce'] : ['focus', 'call', 'calm', 'think', 'press', 'shout']) : pick(['focus', 'glare', 'think']); else if (live && p.guard) F.base = pick(T.def); else if (live && sp > 3.2) F.base = pick(['run', 'run', 'focus', 'shout', 'grit', 'resolve', 'pant', 'holler']); else if (live) F.base = pick(['focus', 'call', 'run', 'mutter'].concat(T.idle)); else F.base = pick(T.idle.concat(p.sta < 0.45 ? ['pant', 'tired', 'exhale', 'blow', 'relief', 'doze'] : ['calm', 'sigh', 'exhale', 'press', 'chew', 'sniff', 'yawn', 'sideEye', 'mutter']));
}
function faceStaff(p, dt) {
  const F = p.face, live = S.phase === 'live'; p.fmT = (p.fmT || 0) - dt; if (p.kind === 'caster') return faceCaster(p, dt); if (p.fmT > 0) return; p.fmT = rand(1.6, 4.5); F.amt = rand(0.75, 1);
  if (p.kind === 'dancer') F.base = pick(['smile', 'grin', 'joy', 'laugh', 'smile', 'wink']); else if (p.kind === 'coach') F.base = S.phase === 'timeout' ? pick(['shout', 'yell', 'shout', 'stern', 'focus']) : live ? pick(['stern', 'focus', 'shout', 'worry', 'glare', 'think', 'yell', 'press', 'holler', 'squint', 'resolve', 'mutter', 'chew', 'hmm', 'grimace']) : pick(['stern', 'think', 'nod', 'sigh', 'protest', 'exhale', 'disgust', 'eyeRoll', 'mutter', 'suspect', 'relief', 'tsk']); else if (p.kind === 'photo') F.base = 'aim2'; else if (p.kind === 'desk') F.base = pick(['calm', 'focus', 'think', 'soft']); else F.base = pick(['stern', 'calm', 'focus', 'stern', 'squint', 'hmm', 'suspect', 'seal']);
}
// 主播：講話時嘴型對著台詞，表情看內容；聽別人講時會笑、點頭、思考
const TALKFACE = t => LAUGH.test(t) ? pick(['laugh', 'joy']) : /？/.test(t) ? pick(['huh', 'awe', 'think', 'soft']) : /漂亮|太強|厲害|精彩|好球|帥/.test(t) ? pick(['joy', 'wow', 'grin']) : /可惜|糟|麻煩|失誤|受傷|不妙/.test(t) ? pick(['worry', 'oops', 'disbelief', 'press']) : /！/.test(t) ? pick(['joy', 'awe', 'shout', 'grin']) : pick(['soft', 'smile', 'stern', 'think', 'calm', 'nod']);
function faceCaster(p, dt) {
  const F = p.face, s = speaking(p.v); if (s) { const t = s.txt || vtx(p.v, s.key) || (s.key.startsWith('Tb') ? (TD.B[p.v] || [])[+s.key.slice(3)] : '') || ''; if (s !== p.fsaid) { p.fsaid = s; p.lip = mouthOf(t); const y = s.key.startsWith('Ty'); F.ev = null; const lf = !y && LAUGH.test(t); emo(p, y ? pick(['wow', 'scream', 'shock', 'joy', 'laugh']) : lf ? 'laugh' : TALKFACE(t), lf ? Math.min(1.5, s.dur) : Math.max(0.7, s.dur), y ? 3 : 2); F.base = lf ? 'smile' : pick(['soft', 'calm', 'smile']); F.amt = 1; p.fmT = s.dur; } const E = s.h && s.h.env, tt = CA.t - s.t0 + 0.04, q = E ? E[Math.min(E.length - 1, Math.max(0, Math.round(tt * 40)))] : 0.45 + 0.4 * Math.sin(tt * 9); F.talk = { s: p.lip, t: tt, d: s.dur, a: clamp((q - 0.06) * 1.7, 0, 1) }; return; }
  F.talk = null; if (p.fmT > 0) return; p.fmT = rand(1.4, 3.4); const o = crew.find(q => q !== p && speaking(q.v)); F.base = o ? pick(['soft', 'nod', 'smile', 'think', 'awe', 'smirk', 'content', 'hmm', 'doubt', 'giggle', 'ooh', 'browUp', 'sideEye']) : S.phase === 'live' && ball.state === 'shot' ? pick(['awe', 'aim']) : pick(['soft', 'calm', 'focus', 'smile', 'think']); F.amt = rand(0.8, 1);
}
// Substitutions change onCourt, never membership. Staff slots are
// populated before play, and later model loads fill their existing A.
let courtPeople = []; const setCourtPeople = () => { courtPeople = [...roster[0], ...roster[1], ...staff]; }; setCourtPeople();
function updateFaces(dt) {
  const ppm = viewHeight * renderer.getPixelRatio() / (2 * Math.tan(camera.fov * D2R / 2)), c = camera.position; for (const p of courtPeople) { const F = p.face; if (!F) continue; const b = p.A.body, P = b.P, h = BN.Head * 3, vis = b.group.visible, on = vis && 0.24 * ppm / Math.max(0.5, Math.hypot(P[h] - c.x, P[h + 1] - c.y, P[h + 2] - c.z)) > 15; if (p.emq) { for (let i = p.emq.length - 1; i >= 0; i--) if ((p.emq[i][0] -= dt) <= 0) { const [, n, s, q] = p.emq.splice(i, 1)[0]; emo(p, n, s, q); } } if ((S.phase === 'replay' || LINK.guest) && (!p.kind && p.onCourt || p.kind === 'ref')) continue; const calc = on || !p.kind && p.onCourt && vis; if (calc) { if (p.kind) faceStaff(p, dt); else faceMood(p, dt); } F.update(dt, b, p.A.look, on, calc);
    if(F.scoreBeat)applyScoreFace(p,S,calc);
  }
}

// ================= 特寫鏡頭 =================
// 死球、走去罰球、兩罰之間：像電視轉播那樣切到球員或教練的臉，一兩秒就切回來；背景做散景
const CU = { p: null, t: 0, T: 0, q: [], a: 0.5 }, _cu = V3();
const cuOK = () => S.phase === 'dead' && !(S.next && S.next.live) && !S.runClock || S.phase === 'ft' && S.ft && !(LINK.guest && LINK.delivery) && !S.ft.b?.serve && !S.ft.b?.to && (S.ft.stage === 'setup' || S.ft.stage === 'between');
function closeup(p, T = 1.9, wait = 0.4) { if (p && p.A && !p.hidden && S.mode !== 'practice' && S.mode !== 'tutorial') CU.q.push([p, T, wait]); }
function cuEnd() { if (!CU.p) return; for (const m of CU.p.A.body.group.children) m.layers.disable(4); CU.p = null; stage.fgNow = null; stage.blur(0); CAM.cut = true; }
// The background pass clears depth for the portrait. A body between the
// lens and the face would therefore look like a giant behind the subject.
// Measure the *cone* from the real lens to the moving head, including
// the two shoulders, and reject shallow backgrounds before cutting in.
function portraitLane(p,h,yaw,d,height,ahead){
  const sn=Math.sin(yaw),cs=Math.cos(yaw);
  const slope=height*viewWidth/(2*viewHeight*d);
  let cost=0;
  for(const q of courtPeople){
    if(q===p || !q.A || q.hidden)continue;
    let x=q.pos.x-h.x,z=q.pos.z-h.z;
    if(x*x+z*z>49)continue;
    if(ahead){
      x+=(q.vel.x-p.vel.x)*ahead;
      z+=(q.vel.z-p.vel.z)*ahead;
    }
    const depth=d-sn*x-cs*z;
    if(depth<-.44 || depth>3.4*d)continue;
    const side=Math.abs(cs*x-sn*z),edge=side-depth*slope;
    if(edge>.45)continue;
    const scale=depth/d;
    if(scale<1.51)return Infinity;
    // Leave breathing space around the head, even for distant faces.
    cost+=Math.max(0,1.1-side/scale)*(.8/scale)+Math.max(0,2.3-scale);
  }
  return cost;
}
function startPortrait(p,T){
  if(!p.A || p.hidden)return;
  const weight=p.A.an.act || p.A.an.ov ? 1 : 0;
  const h=headOf(p,_hd),height=.88+weight*.19;
  let angle,best=Infinity;
  for(const a of [.38,-.38,.68,-.68,.10,-.10,.94,-.94]){
    const yaw=p.facing+a;
    let score=.55*Math.abs(a)-.18*Math.cos(yaw);
    for(const ahead of [0,.22,.48]){
      score+=portraitLane(p,h,yaw,1.56,height,ahead);
      if(score>=best)break;
    }
    if(score<best){best=score;angle=a}
  }
  if(angle==null)return;
  CU.p=p;CU.t=0;CU.T=T;CU.w=weight;CU.a=angle;CU.yaw=p.facing+angle;
  CU.h=h.clone();
  for(const m of p.A.body.group.children)m.layers.enable(4);
  stage.fgNow=[p.A.body.group];
}
function cuCam(dt){
  if(!cuOK()){
    if(!S.pendingFT)CU.q.length=0;
    cuEnd();return false;
  }
  if(!CU.p && CU.q.length && (CU.q[0][2]-=dt)<=0){
    const [p,T]=CU.q.shift();
    startPortrait(p,T);
  }
  if(!CU.p)return false;
  const p=CU.p;
  CU.t+=dt;
  if(CU.t>CU.T || p.hidden || !p.A){cuEnd();return false}
  headOf(p,_hd);
  CU.h.lerp(_hd,1-Math.exp(-dt*13));
  // Keep a walking player's face centred without copying the head bob.
  const drift=CU.h.distanceTo(_hd);
  if(drift>.078)CU.h.lerp(_hd,1-.078/drift);
  CU.yaw+=wrap(p.facing+CU.a-CU.yaw)*(1-Math.exp(-dt*2));
  CU.w=lerp(CU.w,p.A.an.act || p.A.an.ov ? 1 : 0,1-Math.exp(-dt*6));
  const u=smooth(0,1,CU.t/CU.T),d=lerp(1.56,1.46,u);
  const height=lerp(.88,.83,u)+CU.w*.19;
  if(!isFinite(portraitLane(p,CU.h,CU.yaw,d,height,0)) ||
     !isFinite(portraitLane(p,CU.h,CU.yaw,d,height,.095))){
    // Cut back before someone walks through the lens. No actors are
    // hidden and the line-up keeps advancing at game time.
    cuEnd();return false;
  }
  camera.position.set(CU.h.x+Math.sin(CU.yaw)*d,CU.h.y+.026,CU.h.z+Math.cos(CU.yaw)*d);
  camera.lookAt(_cu.set(CU.h.x,CU.h.y-.064-CU.w*.078,CU.h.z));
  setFov(.9,d,height);stage.blur(3.4);CAM.cut=true;return true;
}

import {spinOnFinger} from './finger-spin.js';

// ================= 重播 =================
// 直接錄下每個人的骨架矩陣（每秒 30 格），重播時兩格之間內插，慢動作也很順
const REC = { f: [], pool: [], list: [], max: 170, acc: 0 }, RBN = 56 * 16;   // 44 根骨頭＋12 根輔助骨（肩、腋下、手肘、膝蓋）
// Store the actual floor contact between samples. Straight interpolation
// from a falling ball to a rising ball cuts across the bottom of the arc.
function bounceKey(dt){
  const h=ball.holder?.A.bl;
  const hit=h?.m==='drib' && h.impact;
  return hit && hit.age>0 && hit.age<dt ? {u:1-hit.age/dt,x:hit.x,z:hit.z} : null;
}
function replayPoint(out,a,b,u,hit){
  if(!hit)return out.set(lerp(a[0],b[0],u),lerp(a[1],b[1],u),lerp(a[2],b[2],u));
  const t=u<hit.u?u/hit.u:(1-u)/(1-hit.u),v=u<hit.u?a:b;
  return out.set(lerp(v[0],hit.x,t),lerp(v[1],BALL_R,t),lerp(v[2],hit.z,t));
}
const replaySpin=new THREE.Quaternion();
function recordFrame(dt) {
  if(!(dt>0))return;
  REC.acc+=dt;
  if(REC.acc<.0333)return;
  const t=REC.acc,L=REC.list;
  REC.acc=0;
  // Keep the live roster in one slot table. Never interpolate across a
  // substitution or a change of visible officials, even for identical kits.
  let count=0,changed=false;
  for(let group=0;group<2;group++){
    const people=group?refs:players;
    for(const p of people){
      if(!p.A || p.hidden)continue;
      if(L[count]!==p){L[count]=p;changed=true}
      count++;
    }
  }
  if(changed || count!==L.length){L.length=count;REC.f.length=0}
  // Reuse the same 170 slots after a lineup reset as well as on wrap.
  // All samples retain full-precision matrices, kit motion and face weights.
  const slot=REC.f.length;
  const f=slot===REC.max ? REC.f.shift() :
    (REC.pool[slot]??={b:[],q:[],sq:new Float32Array(BSH.d.length)});
  if(!f.m || f.m.length<count*RBN){
    const cap=Math.max(count,10+refs.length);
    f.m=new Float32Array(cap*RBN);
    f.e=new Float32Array(cap*24);
    f.kit=new Float32Array(cap*5);
    f.sweat=new Float32Array(cap);
    f.sweatTime=new Float32Array(cap);
    f.clothWet=new Float32Array(4*cap);
    f.browDry=new Float32Array(2*cap);
  }
  f.L=L;f.dt=t;
  for(let i=0;i<count;i++){
    const p=L[i],body=p.A.body,u=body.mat.userData.u,o=i*5;
    f.sweat[i]=u.uSweat?.value||0;
    f.sweatTime[i]=u.uSweatTime?.value||0;
    u.uClothWet.value.toArray(f.clothWet,4*i);
    u.uBrowDry.value.toArray(f.browDry,2*i);
    u.uSway.value.toArray(f.kit,o);
    f.kit[o+3]=u.uHem.value.z;f.kit[o+4]=u.uHem.value.w;
    const E=p.face?.E;
    if(E)for(let k=0;k<6;k++)E[k].toArray(f.e,i*24+k*4);
    else f.e.fill(0,i*24,i*24+24);
    const sk=body.sk;
    f.m.set(sk.replayBones??=sk.data.subarray(0,RBN),i*RBN);
  }
  ball.pos.toArray(f.b);f.hit=bounceKey(t);
  ballMesh.quaternion.toArray(f.q);f.sq.set(BSH.d);
  REC.f.push(f);
}
function startReplay() {
  const hl = S.highlight; S.highlight = null; if (REC.f.length < 45) return false; let acc = 0, i = REC.f.length - 1; const back = hl.kind === 'jump' ? 4.2 : 3.4; while (i > 0 && acc < back) acc += REC.f[i--].dt; const F = REC.f.slice(i); let T = 0; for (const f of F) { f.t = T; T += f.dt; }
  S.replay = { F, T, t: 0, side: hl.side, kind: hl.kind, who: hl.who, saved: ball.pos.clone(), cut: 0, cam: Math.random() < 0.5 ? 0 : 1 }; S.phase = 'replay'; { const k = hl.kind === 'dunk' ? 'rdunk' : hl.kind === 'layup' ? 'rlay' : hl.three ? 'r3' : null; if (k) talk(k, { pri: 5, ok: () => S.phase === 'replay', wait: 0.12, gap: 60 }); } for (const p of players) p.A.body._keep = p.A.body.sk.data.slice(0, RBN); for (const r of refs) if (r.A) r.A.body._keep = r.A.body.sk.data.slice(0, RBN); replayCam(S.replay); applyFrame(0); return true;
}
// 重播機位：幾個位置裡挑「鏡頭到籃框之間最少人擋」的（球員、裁判逐格看，場邊的啦啦隊、吉祥物、教練、攝影看現在站哪）；還是貼在鏡頭前的人這段重播不畫
const bonePt = (M, q, c, b, o) => { const x = c[b*3], y = c[b*3+1], z = c[b*3+2]; o[0] = M[q] * x + M[q+4] * y + M[q+8] * z + M[q+12]; o[1] = M[q+1] * x + M[q+5] * y + M[q+9] * z + M[q+13]; o[2] = M[q+2] * x + M[q+6] * y + M[q+10] * z + M[q+14]; return o; };
function replayCam(R) {
  const s = R.side, F = R.F, jump = R.kind === 'jump', C = jump ? [[s * 3.0, 2.1, 9.6], [s * 4.6, 3.3, 9.8]] : [[s * (HX + 1.5), 1.5, 4.4], [s * (BASKET_X - 5.4), 1.3, 7.2], [s * (HX + 1.2), 3.0, 3.6], [s * (BASKET_X - 4.6), 2.9, 7.6], [s * (HX + 1.5), 1.5, -4.4]], pref = jump ? 0 : R.cam ? 0 : 1, tx = s * BASKET_X, ty = 2.0, tz = 0, o = [0, 0, 0], rec = new Set(F[0].L), still = staff.filter(p => p.A && !p.hidden && !rec.has(p) && p.A.body.group.visible);
  let best = 0, bs = 1e9, hide = null; C.forEach((c, ci) => { let sc = ci === pref ? 0 : ci < 2 ? 0.35 : 1.3 + ci * 0.05; const near = new Set(), dx = tx - c[0], dy = ty - c[1], dz = tz - c[2], L2 = dx * dx + dy * dy + dz * dz;
    const see = (p, w) => { const ex = o[0] - c[0], ey = o[1] - c[1], ez = o[2] - c[2], u = (ex * dx + ey * dy + ez * dz) / L2, d = Math.hypot(ex, ey, ez); if (u < 0.02 || u > 0.8) return; const off = Math.hypot(ex - dx * u, ey - dy * u, ez - dz * u), wide = 0.32 + d * 0.16; if (p === R.who) return; if (d < 2.3 && off < wide * 1.7) near.add(p); else if (off < wide) sc += 0.05 * w * clamp(5 / d, 0.3, 2); };
    for (let i = 0; i < F.length; i += 4) { const f = F[i]; for (let k = 0; k < f.L.length; k++) for (const b of [BN.Head, BN.UpperChest]) { bonePt(f.m, k * RBN + b * 16, f.L[k].A.body.c.jp, b, o); see(f.L[k], 1); } }
    for (const p of still) for (const b of [BN.Head, BN.UpperChest]) { bonePt(p.A.body.sk.data, b * 16, p.A.body.c.jp, b, o); see(p, F.length / 4); }
    sc += near.size * 0.12; if (sc < bs) { bs = sc; best = ci; hide = near; } });
  R.cp = C[best]; R.hide = hide; R.base = !jump && (best === 0 || best === 2 || best === 4);
}
// 鏡頭前面太近的人（頭離鏡頭不到兩公尺）先不畫：重播、特寫不會被一顆頭擋住半個畫面
function tooClose(p) { if (S.replay && S.replay.who === p) return false; const b = p.A.body, o = tooClose.o || (tooClose.o = [0, 0, 0]), c = camera.position; bonePt(b.sk.data, BN.Head * 16, b.c.jp, BN.Head, o); return Math.hypot(o[0] - c.x, o[1] - c.y, o[2] - c.z) < 1.9; }
function applyFrame(t) { const R = S.replay, F = R.F; let i = 0; while (i < F.length - 2 && F[i + 1].t <= t) i++; const a = F[i], b = F[i + 1], u = clamp((t - a.t) / Math.max(1e-3, b.t - a.t), 0, 1); a.L.forEach((p, k) => { const D_ = p.A.body.sk.data, o = k * RBN, A = a.m, B = b.m; for (let j = 0; j < RBN; j++) D_[j] = A[o + j] + (B[o + j] - A[o + j]) * u; p.A.body.sk.boneTexture.needsUpdate = true; const cloth = p.A.body.mat.userData.u, j = k*5;
    if(cloth.uSweat && a.sweat)cloth.uSweat.value=lerp(a.sweat[k],b.sweat[k],u);
    if(cloth.uSweatTime && a.sweatTime)cloth.uSweatTime.value=lerp(a.sweatTime[k],b.sweatTime[k],u);
    cloth.uBrowDry.value.set(lerp(a.browDry[2*k],b.browDry[2*k],u),
      lerp(a.browDry[2*k+1],b.browDry[2*k+1],u));
    const w=4*k;
    cloth.uClothWet.value.set(lerp(a.clothWet[w],b.clothWet[w],u),
      lerp(a.clothWet[w+1],b.clothWet[w+1],u),lerp(a.clothWet[w+2],b.clothWet[w+2],u),
      lerp(a.clothWet[w+3],b.clothWet[w+3],u));
    cloth.uSway.value.set(lerp(a.kit[j], b.kit[j], u), lerp(a.kit[j+1], b.kit[j+1], u), lerp(a.kit[j+2], b.kit[j+2], u));
    cloth.uHem.value.z = lerp(a.kit[j+3], b.kit[j+3], u); cloth.uHem.value.w = lerp(a.kit[j+4], b.kit[j+4], u);
    const E = p.face && p.face.E; if (E && a.e) for (let q = 0; q < 6; q++) { const o2 = k * 24 + q * 4; E[q].set(lerp(a.e[o2], b.e[o2], u), lerp(a.e[o2 + 1], b.e[o2 + 1], u), lerp(a.e[o2 + 2], b.e[o2 + 2], u), q === 5 ? 1 : lerp(a.e[o2 + 3], b.e[o2 + 3], u)); } }); replayPoint(ball.pos,a.b,b.b,u,b.hit); ballMesh.quaternion.fromArray(a.q).slerp(replaySpin.fromArray(b.q),u); if (a.sq && b.sq) for (let i = 0; i < 9; i++) BSH.d[i] = lerp(a.sq[i], b.sq[i], u); }
function updateReplay(dt) { const R = S.replay, slow = R.t > R.T - 2.3 && R.t < R.T - 0.4 ? 0.36 : 0.8; R.t += dt * slow; applyFrame(Math.min(R.t, R.T)); if (R.t >= R.T) finishReplay(); }
function finishReplay() { const R = S.replay; S.replay = null; ball.pos.copy(R.saved); BSH.d.set([1, 1, 1, 0, 0, 0, 0, 0, 0]); BSH.k = BSH.kv = 0; BSH.ct = 9; for (const p of [...players, ...refs]) if (p.A && p.A.body._keep) { if(p.A.an.reaction)syncSweat(p.A); p.A.body.sk.data.set(p.A.body._keep); p.A.body.sk.boneTexture.needsUpdate = true; } S.phase = 'dead'; S.timer = 0.01; S.afterReplay = true; CAM.cut = true; }
function skipCinematic() { if (S.phase === 'replay') finishReplay(); else if (S.phase === 'intro') S.introT = 99; }

// ================= 賽前介紹 =================
const IN = { t0: 2.98, per: .9 }, introWho = k => k < 5 ? teams[0][4 - k] : teams[1][k - 5];
function startIntro() {
  leaveShowcase();
  S.phase = 'intro'; S.introT = S.boothElapsed = 0; S.introCard = S.introB = false; S.introH = 0; ball.pos.set(0, -5, 0);
  $('introCard').innerHTML = '';
  for (let t = 0; t < 2; t++) teams[t].forEach((p, i) => { setPos(p, (t ? 1 : -1) * (1.3 + i * 0.95), 1.6, 0); p.intro = 'ui'; p.amb = null; });
  pbpReset(); booth(); if (!talk('pre', { pri: 6, ok: () => S.phase === 'intro', gap: 60, wait: 0.3 })) (S.clubs[0] === 0 && S.clubs[1] === 1 ? cast : (_, o) => live([['=hello', 't:vsa', { s: 't:vsb', t: 1 }]], { ...o, team: 0, must: true, gap: 0 }))(['open'], { pri: 6, ttl: 3, then: [SIDE(['kh.0'], 1, { who: 0, pri: 6, ttl: 2, then: [SIDE(['kh.1'], 1, { who: 1, pri: 6, ttl: 2 })] })] });
}
// 站定亮相：20 個人各有自己的站姿（ui＋背號），有的手上拿球；表情是自己的招牌表情
const uiName = p => sig(p, 'ui'), WIDE = new Set(['ce0', 'ce109']);
function posed(p, dt, yaw) {
  const A = p.A, an = A.an, n = uiName(p); if (!n) { amb(p, null); steer(p, 0, 0, yaw); A.setMode('free'); A.look = camera.position; stepActor(p, dt); return; }
  const c = db.by[n], o = { hl: 0.15, rate:(S.phase==='intro'?1.29:1.10)+p.role*.024, tgt: { x: p.pos.x, z: p.pos.z, yaw } }; let first = false; if (p.amb !== n) { first = true; if (A.bl.on) A.drop(); seq(p, n, { ...o, start: Math.floor(rand(0, c.l * 0.8)) }); an.fresh = true; if (c.b != null) A.take(p.pos.x, 1.2, p.pos.z, 'act'); } else if (!ambOn(p)) seq(p, n, o);
  if(first) p.poseOwn=true, p.poseWait=.25+((p.num*7+p.team*3)%13)*.128;
  if(!A.bl.on && !an.ov && !first){
    p.poseWait-=dt;
    if(p.poseWait<=0){
      // 站成一排亮相：先做自己的招牌動作；雙手平舉、往旁邊伸太遠的會碰到隔壁的人，跳過
      let variant=p.poseOwn ? trademark(p) : nextCelebration(p);p.poseOwn=false;for(let k=0;k<6 && WIDE.has(variant.clip);k++)variant=nextCelebration(p);
      sigCeleb(p,variant,S.phase==='intro'?1.28:1.06);
      p.poseWait=.55+(variant.id%11)*.112;
    }
  }
  A.look = n==='ui11' ? _uiB.set(A.bl.x,A.bl.y-.061,A.bl.z+.13) : c.j && c.j.lk === 2 ? _uiB.set(A.bl.x, A.bl.y, A.bl.z) : camera.position; stepActor(p, dt);
  if (n==='ui11' && A.bl.on && A.body.c.build?.parts)spinOnFinger(A,yaw,dt);
  if (first) A.bl.ox = A.bl.oy = A.bl.oz = 0; turnTo(p, yaw, dt);
}
const _uiB = V3(), UIB = []; function unpose() { for (const p of players) if (p.A) { if (p.A.bl.on) p.A.drop(); amb(p, null); p.A.an.ov = null; p.cel=null; p.A.hands=null; p.A.hd=null; p.A.lkw=1; p.intro = null; } }
// 亮相時手上的球（跟比賽用球同一顆模型）
function uiBalls() { let n = 0; if (S.phase === 'title' || S.phase === 'intro' && !S.introB) for (const p of players) if (p.A && p.A.bl.on && p.A.body.group.visible) { const m = UIB[n] || (UIB[n] = (() => { const q = new THREE.Mesh(ballMesh.geometry, ballMesh.material); q.castShadow = true; q.layers.enable(1); scene.add(q); return q; })()), b = p.A.bl; m.visible = true; m.position.set(b.x, b.y, b.z); if (p.uid === 11) m.rotation.set(0, (p.A.spinTime||0)*14, 0.35); else m.rotation.set(0.5, p.num, 0.3); n++; } for (let i = n; i < UIB.length; i++) UIB[i].visible = false; }
// 什麼時候切到轉播台：開場聊天、暫停中段、節間一開始
function boothTime() { if (!VO.side.length || AUTO || crew.some(p => !p.dressed || !p.deskFit)) return false; const p = S.phase, t = TK.d; if (p === 'intro') return S.introB; if (p === 'break') return !!(S.brkT > 0 && t); return false; }
function updateIntro(dt) {
  for (const p of players) posed(p, dt, 0); const chat = TK.d && TK.d.ctx === 'pre' && (TK.i < TK.d.t.length || (TK.d.t[TK.i - 1][0] !== 'A' && CA.t < TK.end)) && S.introT < 90; if(S.introT>IN.t0-.26 && S.introT<IN.t0 && chat && VO.side.length && !S.boothElapsed)S.introB=true;
  if(S.introB && (!chat || (S.boothElapsed+=dt)>2.1 || S.introT>=90)){
    S.introB=false;
    if(S.introT<90)S.introT=IN.t0;
  } if (!S.introB && !(S.introT >= IN.t0 && S.introT < IN.t0 + 0.12 && speaking('A') && (S.introH += dt) < 2.6)) S.introT += dt;   // 主播把話講完，才一個一個唱名
  // 主播開場白配空拍 → 切到轉播台聊天 → 最後一句回到場上介紹先發
  // 先發介紹：鏡頭從左到右一個一個帶過去，帶到誰就換誰的名字，那個人也會換上自己的招牌表情
  const k = S.introB || S.introT < IN.t0 ? -1 : Math.floor((S.introT - IN.t0) / IN.per + 0.12); if (k !== S.introCard && k >= 0 && k < 10) { S.introCard = k; const p = introWho(k); live([['nm']], { p, pri: 6.5, ttl: 0.3, must: true, gap: 0 }); $('introCard').innerHTML = `<div class="lu one c${p.team}" key="${k}"><b>${p.num}</b><p><span>${p.name}</span><small>${TEAM_INFO[p.team].name}　${POS_NAMES[p.role]}　${p.hcm} cm　${p.arch}</small><small class="hb">${(profileOf(p.uid) || {}).nature || ''}　最愛${HOBBY[p.uid] || '籃球'}　招牌：${MOVE_NAME[p.bag.go] || '全能'}</small></p></div>`; $('intro').classList.add('show'); if (p.fc) emo(p, p.fc[1], IN.per + 0.9, 4); } if (S.introT > IN.t0 + IN.per * 10 + 0.35) { S.introB = false; $('intro').classList.remove('show'); unpose(); startTipoff(); CAM.cut = true; } }
// 節間：先看轉播台聊幾秒，再出現數據；點一下畫面直接看數據
function showBreak() { S.brkT = 0; $('brk').classList.add('show'); }
function updateBreak(dt) { if (S.brkT > 0 && (S.brkT -= dt) <= 0) showBreak(); }
addEventListener('pointerdown', () => { if (S.phase === 'break' && S.brkT > 0) showBreak(); }, true);

// Preview live overlays on the same rig used on court. A reserve stays a
// reserve, even when selected while the other models are still loading.
let showcase=null;
const poseLabels=['握拳','食指','勝利','三分','拇指','四指','OK','電話','搖滾','張掌'];
function leaveShowcase(){
  if(!showcase)return;
  const {player:p,origin}=showcase;
  p.A.an.ov=null;p.A.hands=null;p.cel=null;p.A.hd=null;p.A.lkw=1;p.amb=null;
  p.A.body.cloth?.reset();
  setPos(p,...origin);
  showcase=null;
  document.body.classList.remove('posing');
  CAM.cut=true;
}
function selectPose(i){
  const v=celebration(i),p=showcase.player;
  showcase.variant=v;
  $('poseIndex').value=v.id+1;
  $('poseInfo').textContent='左手　'+poseLabels[v.l]+'　／　右手　'+poseLabels[v.r];
  sigCeleb(p,v);
}
function selectModel(index){
  const p=roster.flat()[index];
  if(!p?.A)return;
  leaveShowcase();
  showcase={player:p,loading:true,origin:[p.pos.x,p.pos.z,p.facing],angle:0};
  document.body.classList.add('posing');
  if(p.A.bl.on)p.A.drop();
  amb(p,null);
  p.A.an.ov=null;p.action=null;clearBenchPose(p);
  p.A.body.cloth?.reset();p.A.setMode('free');
  setPos(p,0,1.1,0);
  $('posePlayer').value=index;
  $('poseOrbit').value=0;$('poseZoom').textContent='上身特寫';
  selectPose(+$('poseIndex').value-1);
}
function stepShowcase(dt){
  const v=showcase,p=v.player;
  // Bench players are fetched in the background during the opening.
  if(v.loading){
    v.loading=false;
    for(const option of $('posePlayer').options)if(option.disabled){
      const i=+option.value;
      if(roster[Math.floor(i/10)][i%10].A)option.disabled=false;
      else v.loading=true;
    }
  }
  if(!p.A.an.ov)sigCeleb(p,v.variant);
  const goal=p.A.an.goal;
  Object.assign(goal,{vx:0,vz:0,yaw:0,tx:0,tz:1.1});
  p.A.look=_uiB.set(0,1.64,5);
  stepActor(p,dt);
}
$('browsePoses').onclick=()=>{
  $('posePlayer').replaceChildren(...roster.flat().map((p,i)=>{
    const item=new Option(CLUBS[p.club].name+'　#'+p.num+' '+p.name,i);
    item.disabled=!p.A;return item;
  }));
  selectModel(2);
};
$('posePlayer').onchange=e=>selectModel(+e.target.value);
$('posePrev').onclick=()=>selectPose(showcase.variant.id-1);
$('poseNext').onclick=()=>selectPose(showcase.variant.id+1);
$('poseShuffle').onclick=()=>selectPose(showcase.variant.id+3571);
$('poseIndex').onchange=e=>selectPose(clamp(Math.floor(+e.target.value),1,POSE_COUNT)-1);
$('poseIndex').onkeydown=e=>{e.stopPropagation();if(e.key==='Enter')e.target.blur()};
$('poseZoom').onclick=()=>{$('poseZoom').textContent=(showcase.close=!showcase.close)?'全身':'上身特寫'};
$('poseExit').onclick=()=>{leaveShowcase();titleScene();$('browsePoses').focus()};

// ================= 灌籃定格：慢動作起跳 → 看見球落入網後才定格 → 臉部特寫 → 墨散開、掛在籃框上盪 =================
// 階段：wait 等球員飛到籃框附近、rise 慢動作起跳及離手、ink1 全身水墨定格、ink2 臉部水墨特寫、back 恢復彩色看他掛框。點一下畫面可以跳過
let INKER = null, inkTry = false;
const CIN = { p: null, st: '', t: 0, T: 0, skip: false, cover: false, tr: [] }, INKON = !AUTO || params.has('ink');
function inkLoad() { if (inkTry) return; inkTry = true; get('ink.webp', 1).then(im => { INKER = new Ink(renderer, scene, im); inkWarm(); }).catch(() => { inkTry = false; }); }
// 先偷偷畫一張小的，讓顯示卡把水墨程式編譯好，第一次灌籃才不會卡一下
function inkWarm() { try { const p = players.find(q => q.A); if (p && stage) inkBody(p, true); } catch (e) { console.warn(e); } }
// 這球會不會進，起飛後就先決定好；會進的才放慢鏡頭
function cineQueue(p) { if (CIN.p && CIN.p.action !== 'hang' && CIN.st === 'back') cineEnd(); if (!INKON || !INKER || CIN.p || linked() || SET.quality === 'low' && Math.random() < 0.5 || !['live', 'practice', 'contestD'].includes(S.phase)) return; Object.assign(CIN, { p, st: 'wait', t: 0, T: 0, skip: false, cover: false, tr: [], act: p.A.an.act, dunk:p.dunk, through:false, netTime:0, clearTime:0, nextTrace:0, full: p.team === 0 || Math.random() < 0.5 }); }
function cineEnd() { const p = CIN.p; CIN.p = CIN.act = CIN.dunk = null; CIN.through = false; CIN.st = ''; CIN.need = 0; CIN.cover = false; CIN.tr.length = 0; document.body.classList.remove('ink','ink-score'); CAM.cut = true; if (p) for (const q of players) inkMark(q, 0); sfx.hush(0); }
function dunkWill(p) { // 先算好這個灌籃會不會進
  const dk = p.dunk; if (p.forceMake != null) return p.forceMake; if (dk && dk.mk != null) return dk.mk; return !opp(p).some(q => q.A && !downed(q) && (airborne(q) || q.action === 'block' || q.action === 'contest') && hyp(q.pos.x - basketX(p.team), q.pos.z) < 1.6); }   // 旁邊有人跳起來要封，就不放慢（可能被他的手碰到球）
const TRJ = [BN.LHand, BN.RHand, BN.LFoot, BN.RFoot, BN.Hips, BN.Head, BN.LLeg, BN.RLeg];
function cineRec() {
  // A 240 Hz screen should keep the same length of brush trails as 60 Hz.
  if(CIN.T+1e-6<CIN.nextTrace)return;
  CIN.nextTrace=Math.max(CIN.nextTrace+1/60,CIN.T+.5/60);
  const P = CIN.p.A.body.P, f = new Float32Array(TRJ.length * 3 + 3); TRJ.forEach((b, i) => { f[i * 3] = P[b * 3]; f[i * 3 + 1] = P[b * 3 + 1]; f[i * 3 + 2] = P[b * 3 + 2]; }); f[24] = ball.pos.x; f[25] = ball.pos.y; f[26] = ball.pos.z; CIN.tr.push(f); if (CIN.tr.length > 90) CIN.tr.shift(); }
// Only the scoring plane can confirm the finish. The animation event,
// a predicted make and grabbing the rim all happen before the crossing.
function cineScored(shot,side) {
  const C=CIN,p=C.p;
  if(!p || C.st!=='rise' || C.through || shot?.kind!=='dunk' ||
     shot.shooter!==p || shot.team!==p.team || p.dunk!==C.dunk ||
     !shot.make || ball.missed || ball.holder || ball.state!=='shot' ||
     ball.vel.y>=0 || Math.sign(C.dunk.rim.x)!==side)return;
  C.through=true;
  C.netTime=C.clearTime=0;
}
// 每格先問這裡：回傳這一格要走多少遊戲時間（0＝定格）
function cineStep(dt) {
  const C=CIN,p=C.p;
  if(!p || S.paused)return dt;
  C.T+=dt; C.t+=dt;
  if(C.skip || !p.A || !p.onCourt || !['live','practice','contestD','dead','ft'].includes(S.phase)){
    cineEnd();return dt;
  }
  if(C.st==='wait'||C.st==='rise'){
    const an=p.A.an,act=an.act;
    const flying=p.action==='dunk' && act && act===C.act;
    const hanging=p.action==='hang';
    if(!p.dunk || p.dunk!==C.dunk || (!flying && !hanging) || C.T>3 ||
       (!ball.holder && ball.missed) || (ball.holder && ball.holder!==p) ||
       (!C.through && !ball.holder && (ball.state!=='shot'||ball.shot?.shooter!==p))){
      cineEnd();return dt;
    }
    if(C.st==='wait'){
      if(!flying){cineEnd();return dt}
      if(an.f<act.ev.rel-8.5){
        if(act.ev.off!=null && an.f>act.ev.off-3)cineRec();
        return dt;
      }
      if(!dunkWill(p)){cineEnd();return dt}
      C.st='rise';C.t=0;
      cineShot(p);sfx.whoosh();document.body.classList.add('ink');
    }
    if(C.t>1.8){cineEnd();return dt}
    cineRec();
    if(!C.through)return dt*.45;
    const r=C.dunk.rim;
    if(ball.holder || ball.vel.y>=0 || hyp(ball.pos.x-r.x,ball.pos.z-r.z)>RIM_R){
      cineEnd();return dt;
    }
    // Keep the colour shot running through the net. On the first step
    // with the whole ball below the iron the previous frame may still
    // show it in the hoop. Allow several displayed frames before the cut.
    C.netTime+=dt;
    const clear=r.y-ball.pos.y;
    if(clear>BALL_R+.015)C.clearTime+=dt;
    if(C.netTime<.18 || C.clearTime<.09 || clear<.245)return dt*.22;
    C.approach=C.shot; C.roll=C.sway;
    frameDunk(p);
    C.st='ink1';C.t=0;C.need=1;
    S.slowmo=0;S.shake=0;
    p.face?.play(C.fx=pick(['roar','roar','roar','scream','yell']),2.2,9,.001);
    sfx.ink();sfx.hush(.75);buzz(90);
    return 0;
  }
  if (C.st === 'ink1') { if (C.t > (C.full ? 0.50 : 0.36)) { C.t = 0; if (C.full) { C.st = 'ink2'; C.need = 2; } else { cineReturn(); } } return 0; }
  if (C.st === 'ink2') { if (C.t > 0.48) { cineReturn(); } return 0; }
  if(C.st==='back'){
    // The impact happened before the freeze. Don't shake the camera or
    // replay the hit a second time while the player is already swinging.
    if(C.t>=.27 && !C.scoreShown && S.phase==='dead'){
      C.scoreShown=true;document.body.classList.add('ink-score');
    }
    if(C.t>1.7 || (p.action!=='hang' && C.t>.7)){cineEnd();return dt}
    return dt*lerp(.52,1,smooth(.2,.82,C.t));
  }
  return dt;
}
function cineReturn(){
  // Return to the live side of the glass. The portrait can look through
  // the backboard in the ink pass, but the colour pass renders its frame.
  CIN.st='back'; CIN.t=0; CIN.cover=false; CIN.scoreShown=false;
  CIN.shot=CIN.approach; CIN.sway=CIN.roll; CIN.look=null;
  sfx.hush(0);
}
// ---- 鏡頭 ----
function cineShot(p) { // 挑角度：底線低角度正面、側面低角度；選看得最清楚、比較沒人擋的那一個
  const d = p.dunk, rim = d.rim, s = Math.sign(rim.x), g = [d.dir.x, d.dir.z], n = [-g[1], g[0]], L = []; for (const sd of [1, -1]) { L.push({ k: 'base', x: rim.x - g[0] * 1.9 + n[0] * 1.55 * sd, z: rim.z - g[1] * 1.9 + n[1] * 1.55 * sd, y: 1.10, w: .78 }); L.push({ k: 'side', x: rim.x + g[0] * 0.5 + n[0] * 3.0 * sd, z: rim.z + g[1] * 0.5 + n[1] * 3.0 * sd, y: 1.54, w: .04 }); L.push({ k: 'q', x: rim.x + g[0] * -0.7 + n[0] * 2.7 * sd, z: rim.z - g[1] * 0.7 + n[1] * 2.7 * sd, y: 1.35, w: .18 }); }
  let best = null, bs = 1e9; const hx = rim.x + g[0] * 0.3, hz = rim.z + g[1] * 0.3; for (const c of L) { let v = c.w + rand(0, .21); if (Math.abs(c.x) > HX + 1.4) v += 1.5; for (const q of [...players, ...refs]) { if (q === p || !q.A) continue; const ax = hx - c.x, az = hz - c.z, l2 = ax * ax + az * az, t = clamp(((q.pos.x - c.x) * ax + (q.pos.z - c.z) * az) / l2, 0, 1), e = hyp(q.pos.x - c.x - ax * t, q.pos.z - c.z - az * t); if (t < 0.85) v += Math.max(0, 0.75 - e) * 3 * (1.1 - t * 0.6); } if (c.x * s > BOARD_X + 2.2 && c.y > 1.2) v += 1; if (v < bs) { bs = v; best = c; } }
  Object.assign(CIN, { fc: null, fs: 0, shot: best, sway: Math.random() < 0.5 ? 1 : -1, seed: Math.random() * 50, look: null });
}
// 以肩、肘、腕檢查持球側，雙手灌籃要兩邊都已伸展。
// Share the same visibility test between the ink shot and film room.
// Use the actual skinned face axes. A forearm behind the ear should not
// cost us the view of an eye. A wrist between the lens and eye should.
function portraitSight(m,joint,scale,ballPos) {
  const h=BN.Head*16, origin=joint(BN.Head);
  const side=V3().fromArray(m,h),up=V3().fromArray(m,h+4),forward=V3().fromArray(m,h+8);
  const at=(x,y,z)=>origin.clone().addScaledVector(side,x*scale)
    .addScaledVector(up,y*scale).addScaledVector(forward,z*scale);
  const center=at(0,.111,.055);
  const features=[at(-.035,.12,.115),at(.035,.12,.115),at(0,.045,.117)];
  const arms=[];
  for(const j of [BN.LArm,BN.RArm]){
    const elbow=joint(j+1),wrist=joint(j+2);
    arms.push([joint(j),elbow,.086*scale],[elbow,wrist,.059*scale]);
  }
  const ray=new THREE.Ray();
  function gap(cameraPos){
    let space=1;
    for(const feature of features){
      ray.origin.copy(feature);
      ray.direction.subVectors(cameraPos,feature).normalize();
      for(const [a,b,r] of arms){
        space=Math.min(space,Math.sqrt(Math.max(0,ray.distanceSqToSegment(a,b)))-r);
      }
      if(ballPos)space=Math.min(space,ray.distanceToPoint(ballPos)-BALL_R);
    }
    return space;
  }
  return {center,forward,gap};
}
function dunkSight(p){
  const b=p.A.body;
  return portraitSight(b.sk.data,j=>V3().fromArray(b.P,j*3),b.c.build.headScale||1,ball.pos);
}
// 沿著扣球方向的側面構圖。比較投影後的前臂長度、頭與網的間隔，避免手肘指向鏡頭。
function frameDunk(p) {
  const {rim,dir,hand,two} = p.dunk, P = p.A.body.P;
  if (p.A.body.c.build?.parts && !params.has('originalCam')) {
    // Evaluate the actual pose in perspective. Keep the face clear of
    // both arms and the hanging net without changing either hand's grip.
    const joint=i=>V3().fromArray(P,i*3),sight=dunkSight(p),head=sight.center;
    const shoulders=joint(BN.LArm).sub(joint(BN.RArm));
    const front=Math.atan2(-shoulders.z,shoulders.x);
    const arms=[BN.LArm,BN.RArm].map(i=>[joint(i),joint(i+1),joint(i+2)]);
    const bottom=V3().copy(rim).add(V3(0,-.43,0));
    const from=CIN.shot,axis=V3(from.x-rim.x,0,from.z-rim.z).normalize();
    // Stay on the approach side of the line of action, so the ball,
    // backboard and body don't swap sides on the cut to ink.
    const side=axis.z*dir.x-axis.x*dir.z;
    const footL=joint(BN.LFoot),footR=joint(BN.RFoot);
    let best=-Infinity;
    for(const sd of [-1,1])for(let i=0;i<=16;i++){
      const yaw=front+sd*i*.108;
      const x=Math.sin(yaw),z=Math.cos(yaw);
      const lateral=z*dir.x-x*dir.z;
      if(Math.abs(side)>.25 && lateral*side<0)continue;
      for(const height of [1.21,1.88,2.64,3.34]){
        const cameraPos=V3(rim.x+x*4.2,height,rim.z+z*4.2);
        const view=cameraPos.clone().sub(head),distance=view.length();
        view.normalize();
        const right=V3(view.z,0,-view.x).normalize(),up=view.clone().cross(right);
        const project=pt=>{
          const v=pt.clone().sub(head);
          return new THREE.Vector2(v.dot(right),v.dot(up)).multiplyScalar(distance/(distance-v.dot(view)));
        };
        const clearance=(a,b)=>{
          const d=b.clone().sub(a);
          return a.clone().addScaledVector(d,clamp(-a.dot(d)/(d.lengthSq()||1),0,1)).length();
        };
        const net=clearance(project(rim),project(bottom));
        const pts=arms.map(arm=>arm.map(project));
        let score=1.4*axis.dot(view)+1.2*Math.cos(yaw-front)-.15*Math.abs(height-2.3)
           -4*Math.max(0,.48-Math.abs(lateral))
           +2.8*view.dot(sight.forward)-78*Math.max(0,.046-sight.gap(cameraPos))
           -45*Math.max(0,.356-net)-18*Math.max(0,.32-project(ball.pos).length());
        for(let h=0;h<2;h++){
          const [sh,el,wr]=pts[h];
          const gap=Math.min(clearance(sh,el),clearance(el,wr));
          score+=5*Math.min(gap,.255)-48*Math.max(0,.197-gap);
          if(two || hand===h)score+=1.7*sh.distanceTo(wr);
        }
        score+=2.3*Math.min(.41,pts[0][2].distanceTo(pts[1][2]));
        score+=.75*Math.min(.8,project(footL).distanceTo(project(footR)));
        if(score>best){
          best=score;
          CIN.shot={k:'finish',x:cameraPos.x,y:height,z:cameraPos.z};
          CIN.sway=sd; CIN.look=null;
        }
      }
    }
    return;
  }
  const pos = k => V3().fromArray(P, k*3);
  const head = pos(BN.Head), v = head.clone().sub(rim); v.y = 0;
  if (v.length() < .18) v.copy(dir);
  v.normalize();
  const eyes = V3(0,0,1).applyQuaternion(new THREE.Quaternion().fromArray(p.A.body.D, BN.Head*4));
  let best = -Infinity;
  for (const sd of [-1,1]) for (const angle of (two ? [1.4,1.8,2.08,2.29,2.43] : [1.25,1.55,1.83,2.08])) {
    const ray = v.clone().applyAxisAngle(V3(0,1,0),angle*sd);
    const right = V3(ray.z,0,-ray.x);
    const projected = vec => hyp(vec.dot(right),vec.y);
    let score = Math.min(.62, Math.abs(head.clone().sub(rim).dot(right)))*4 + eyes.dot(ray)*.33;
    for (const k of two ? [BN.LArm, BN.RArm] : [hand ? BN.RArm : BN.LArm]) {
      const sh = pos(k), el = pos(k+1), wr = pos(k+2);
      score += 2.8*projected(wr.clone().sub(sh)) + projected(wr.clone().sub(el));
      score += .5*sh.clone().sub(head).dot(ray);
    }
    if (two) {
      const hands = pos(BN.LHand).sub(pos(BN.RHand));
      score += projected(hands)*6 + eyes.dot(ray)*1.45;
      for (const k of [BN.LForeArm, BN.RForeArm]) {
        const elbow = pos(k).sub(head);
        score += 2.4*Math.min(.18, Math.abs(elbow.dot(right)));
      }
    }
    if (score > best) {
      best = score;
      CIN.shot = { k:'finish', x:rim.x+ray.x*3.35, y:2.42, z:rim.z+ray.z*3.35 };
      CIN.look = null; CIN.sway = sd;
    }
  }
}
const _in = V3(), _in2 = V3(), _in3 = V3();
const FITJ = [BN.Head, BN.LHand, BN.RHand, BN.LFoot, BN.RFoot, BN.LLeg, BN.RLeg, BN.LToe, BN.RToe, BN.Hips], _fm = new THREE.Matrix4(), _fr = V3(), _fu2 = V3(), _ff = V3();
// 把整個人和籃框剛好裝進畫面：回傳畫面中心要偏多少、需要多高的視角（都用 tan）
function cineFit(P, rim) {
  _fm.copy(camera.matrixWorld).invert(); let y0 = 9, y1 = -9, x0 = 9, x1 = -9; const add = (x, y, z) => { _in.set(x, y, z).applyMatrix4(_fm); const d = Math.max(0.3, -_in.z), a = _in.x / d, b = _in.y / d; x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); };
  // Keep the lower edge of the swaying net in view. Once the player
  // swings away, the loose ball must not drag the camera to the floor.
  if(CIN.st!=='back')add(ball.pos.x,ball.pos.y+BALL_R,ball.pos.z);
  add(rim.x,rim.y-.48,rim.z);
  for (const j of FITJ) add(P[j * 3], P[j * 3 + 1] + (j === BN.Head ? 0.17 : 0), P[j * 3 + 2]); for (const a of [0, 1.57, 3.14, 4.71]) add(rim.x + Math.cos(a) * RIM_R, rim.y + 0.05, rim.z + Math.sin(a) * RIM_R); const asp = innerWidth / innerHeight; return [(x0 + x1) / 2, (y0 + y1) / 2, Math.max(y1 - y0, (x1 - x0) / asp * 1.25)];
}
function cineCam() {
  const C = CIN, p = C.p; if (!p || C.st === 'wait') return false; const P = p.A.body.P, c = C.shot, rim = p.dunk ? p.dunk.rim : C.rim; C.rim = rim; if (C.st === 'ink2') { faceCam(p); return true; }
  const k = C.st === 'rise' ? smooth(0, 0.6, C.t) : 1, bk = C.st === 'back' ? C.t : 0, first = !C.look, dx = c.x - rim.x, dz = c.z - rim.z, a = (bk * 0.10 - (1 - k) * 0.12) * C.sway, cs = Math.cos(a), sn = Math.sin(a), r = 1 + (1 - k) * 0.12 + bk * 0.03; if (first) C.look = V3(rim.x, 2.3, rim.z); camera.position.set(rim.x + (dx * cs - dz * sn) * r, c.y + bk * 0.05, rim.z + (dx * sn + dz * cs) * r); if (S.shake > 0) { camera.position.x += rand(-1, 1) * S.shake * 0.05; camera.position.y += rand(-1, 1) * S.shake * 0.05; }
  if(C.st==='back' || C.st==='rise'){
    const side=Math.sign(rim.x);
    // Travel along the baseline if the orbit would put the lens behind
    // the board. Preserve the camera radius so the framing doesn't jump.
    if(camera.position.x*side>BOARD_X-.10){
      const limit=side*(BOARD_X-.10)-rim.x;
      camera.position.x=rim.x+limit;
      camera.position.z=rim.z+Math.sign(dz||C.sway)*Math.sqrt((dx*dx+dz*dz)*r*r-limit*limit);
    }
  }
  const tilt = 0.14 * C.sway * (C.st === 'back' ? 1 - smooth(0.2, 1.1, bk) : k), aim = () => { _ff.copy(C.look).sub(camera.position).normalize(); _in3.set(_ff.z, 0, -_ff.x).normalize(); camera.up.set(_in3.x * tilt, 1, _in3.z * tilt).normalize(); camera.lookAt(C.look); camera.up.set(0, 1, 0); camera.updateMatrixWorld(); };
  aim(); const sn_ = C.st === 'rise' && !first ? 1 - Math.exp(-realDt * 7) : C.st === 'back' && !first ? 1 - Math.exp(-realDt * 6) : 1; for (let i = 0; i < (sn_ === 1 ? 3 : 1); i++) { const F = cineFit(P, rim), D_ = camera.position.distanceTo(C.look); _fr.set(1, 0, 0).applyQuaternion(camera.quaternion); _fu2.set(0, 1, 0).applyQuaternion(camera.quaternion); C.look.addScaledVector(_fr, F[0] * D_ * sn_).addScaledVector(_fu2, F[1] * D_ * sn_); const h = clamp(F[2] * (C.st === 'ink1' ? 1.23 : 1.22 + (1 - k) * 0.12), 0.5, 1.5); C.fh = first && !i ? h : lerp(C.fh, h, sn_); aim(); }
  const v = clamp(2 * Math.atan(C.fh / 2) / D2R, 20, 74), asp = innerWidth / Math.max(1, innerHeight); if (Math.abs(camera.fov - v) > 0.005 || Math.abs(camera.aspect - asp) > 1e-3) { camera.fov = v; camera.aspect = asp; camera.updateProjectionMatrix(); } CAM.cut = true; return true;
}
// Freeze the same pose for the close-up. Move the camera around the
// face instead of turning the head into the raised arm for the cut.
function portraitCam(p) {
  const C=CIN;
  if(!C.fc){
    const {center,forward,gap}=dunkSight(p);
    const front=Math.atan2(forward.x,forward.z),pitch=Math.asin(clamp(forward.y,-1,1));
    let best=-Infinity;
    const lens=V3();
    const sideView=V3(C.shot.x-center.x,C.shot.y-center.y,C.shot.z-center.z).normalize();
    for(let i=-10;i<=10;i++)for(let j=-6;j<=3;j++){
      const az=i*.087,el=clamp(pitch+j*.09,-.55,.78),yaw=front+az;
      lens.set(Math.sin(yaw)*Math.cos(el),Math.sin(el),Math.cos(yaw)*Math.cos(el));
      const facing=lens.dot(forward),continuity=lens.dot(sideView);
      lens.multiplyScalar(1.78).add(center);
      const clear=gap(lens);
      const score=.34*continuity+1.5*facing+4*Math.min(.099,clear)-60*Math.max(0,.04-clear)
        -Math.abs(Math.abs(az)-.31)-1.7*Math.abs(el-pitch+.13)+(C.sway*az>0?.075:0);
      if(score>best){best=score;C.fc=[yaw,el,az]}
    }
    C.fs=Math.sign(C.fc[2])||C.sway||1;
    C.portrait=center;
  }
  const [yaw,el]=C.fc,d=lerp(1.85,1.71,clamp(C.t/.48,0,1));
  const sn=Math.sin(yaw),cs=Math.cos(yaw),roll=.10*C.fs;
  camera.position.set(sn*Math.cos(el),Math.sin(el),cs*Math.cos(el)).multiplyScalar(d).add(C.portrait);
  camera.up.set(cs*roll,1,-sn*roll).normalize();
  camera.lookAt(C.portrait.x,C.portrait.y-.041,C.portrait.z);
  camera.up.set(0,1,0);
  camera.updateMatrixWorld();
  setFov(.425,d,.50);
  CAM.cut=true;
}
function faceCam(p) {
  if(p.A.body.c.build?.parts && !params.has('originalCam'))return portraitCam(p);
  const C=CIN,D_=p.A.body.D,P=p.A.body.P,o=BN.UpperChest*4;
  headOf(p,_hd);
  if (!C.fc) { _in.set(0, 0, 1).applyQuaternion(_q0.set(D_[o], D_[o + 1], D_[o + 2], D_[o + 3])); const y0 = Math.atan2(_in.x, _in.z); let bs = -1e9; for (const az of ([0.45, -0.45, 0.25, -0.25, 0.7, -0.7, 0, 1.0, -1.0, 1.35, -1.35])) for (const el of ([-0.12, -0.30, 0.05, 0.22])) { const y = y0 + az; _in.set(Math.sin(y) * Math.cos(el), Math.sin(el), Math.cos(y) * Math.cos(el)); let c = 9; for (const [a, b] of [[BN.LArm, BN.LForeArm], [BN.LForeArm, BN.LHand], [BN.RArm, BN.RForeArm], [BN.RForeArm, BN.RHand]]) for (let u = 0; u <= 1.25; u += 0.25) { const x = lerp(P[a * 3], P[b * 3], u) - _hd.x, yy = lerp(P[a * 3 + 1], P[b * 3 + 1], u) - _hd.y, z = lerp(P[a * 3 + 2], P[b * 3 + 2], u) - _hd.z, t = x * _in.x + yy * _in.y + z * _in.z; if (t > 0.0 && t < 1.1) c = Math.min(c, hyp(x - _in.x * t, yy - _in.y * t, z - _in.z * t) / (0.3 + 0.7 * (1 - t / 1.78))); } const s = Math.min(c, 0.32) * 7 - Math.abs(Math.abs(az) - .4) * .5 - Math.abs(el + .12) * .7 + (az * C.sway > 0 ? 0.04 : 0); if (s > bs) { bs = s; C.fc = [y, el, az]; } } C.fs = Math.sign(C.fc[2]) || 1; }
  const [y, el] = C.fc, u = C.t / 0.48, d = lerp(1.85, 1.71, u), sd = C.fs; _in.set(Math.sin(y) * Math.cos(el), Math.sin(el), Math.cos(y) * Math.cos(el)); _in2.set(_in.z, 0, -_in.x).normalize(); camera.position.set(_hd.x + _in.x * d, _hd.y + _in.y * d, _hd.z + _in.z * d); camera.up.set(_in2.x * 0.16 * sd, 1, _in2.z * 0.16 * sd).normalize(); camera.lookAt(_in3.set(_hd.x, _hd.y - .046, _hd.z)); camera.up.set(0, 1, 0); camera.updateMatrixWorld(); setFov(.39, d, p.dunk?.two ? .56 : .51); CAM.cut = true;
}
// 頭轉向鏡頭（留 20 度左右的側臉）：回傳還原用的函式
const _m0 = new THREE.Matrix4();
function faceTurn(p) {
  const b = p.A.body, D_ = b.D, P = b.P, n = BN.Neck, h = BN.Head, kD = D_.slice(), kP = P.slice(), sd = CIN.fs || 1, y = CIN.fc[0] - 0.36 * sd, el = clamp(CIN.fc[1] * 0.6 + 0.02, -0.2, 0.1), f = _in.set(Math.sin(y) * Math.cos(el), Math.sin(el), Math.cos(y) * Math.cos(el)), x = _in2.set(f.z, -0.10 * sd, -f.x).normalize(), up = _in3.crossVectors(f, x).normalize(); x.crossVectors(up, f); _q0.setFromRotationMatrix(_m0.makeBasis(x, up, f)); const q1 = new THREE.Quaternion(D_[n * 4], D_[n * 4 + 1], D_[n * 4 + 2], D_[n * 4 + 3]).slerp(_q0, 0.5), of = b.c.off; q1.toArray(D_, n * 4); _q0.toArray(D_, h * 4); _in.set(of[h * 3], of[h * 3 + 1], of[h * 3 + 2]).applyQuaternion(q1); P[h * 3] = P[n * 3] + _in.x; P[h * 3 + 1] = P[n * 3 + 1] + _in.y; P[h * 3 + 2] = P[n * 3 + 2] + _in.z; b.skin(); return () => { D_.set(kD); P.set(kP); b.skin(); };
}
// 擋在鏡頭前面的人先不畫（鏡頭切回去就恢復）
function cineClear() { const C = CIN, p = C.p; if (!p || C.st === 'wait') return; const P = p.A.body.P, cx = camera.position.x, cz = camera.position.z, ax = P[0] - cx, az = P[2] - cz, l2 = ax * ax + az * az || 1; for (const q of [...players, ...refs]) { if (q === p || !q.A || !q.A.body.group.visible) continue; const x = q.pos.x - cx, z = q.pos.z - cz, t = (x * ax + z * az) / l2, e = hyp(x - ax * t, z - az * t); if (hyp(x, z) < 1.1 || (t > 0 && t < 0.72 && e < 0.42 + 0.25 * t)) q.A.body.group.visible = false; } }
const _q0 = new THREE.Quaternion();
// ---- 作畫 ----
function inkMark(q, v) { if (!q.A) return; const m0 = q.A.body.mat, u = m0 && m0.userData.u && m0.userData.u.uInk; if (u) u.value = v; for (const m of q.A.body.group.children) if (v) m.layers.enable(5); else m.layers.disable(5); }
const _lp0 = V3(), _lk = V3();
function inkLight(on, bk) { // 作畫時換成強烈的側光，肌肉和五官的明暗才分明
  const L = stage.lights; if (!on) { L.hemi.intensity = bk[0]; L.key.intensity = bk[1]; L.back.intensity = bk[2]; L.side.intensity = bk[3]; scene.environmentIntensity = bk[4]; L.key.shadow.intensity = bk[5]; L.key.position.copy(bk[6]); L.key.target.position.copy(bk[7]); L.key.target.updateMatrixWorld(); L.back.position.copy(bk[8]); L.back.target.position.copy(bk[9]); L.back.target.updateMatrixWorld(); return; }
  const b = [L.hemi.intensity, L.key.intensity, L.back.intensity, L.side.intensity, scene.environmentIntensity, L.key.shadow.intensity, L.key.position.clone(), L.key.target.position.clone(), L.back.position.clone(), L.back.target.position.clone()], sd = CIN.sway || 1; L.hemi.intensity = CIN.st === 'ink2' ? .31 : .21; L.side.intensity = 0; scene.environmentIntensity = 0.10; L.key.intensity = 4.4; L.back.intensity = 1.5; L.key.shadow.intensity = 0; _lp0.set(0.95 * sd, 0.70, 0.32).applyQuaternion(camera.quaternion).multiplyScalar(12); _lk.copy(CIN.look || camera.position); L.key.position.copy(_lk).add(_lp0); L.key.target.position.copy(_lk); L.key.updateMatrixWorld(); L.key.target.updateMatrixWorld(); _lp0.set(-1.0 * sd, 0.35, -0.75).applyQuaternion(camera.quaternion).multiplyScalar(12); L.back.position.copy(_lk).add(_lp0); L.back.target.position.copy(_lk); L.back.updateMatrixWorld(); L.back.target.updateMatrixWorld(); return b;
}
const scr = (x, y, z, asp) => { _in.set(x, y, z).project(camera); return [(_in.x + 1) / 2 * asp, (_in.y + 1) / 2]; };
function inkBody(p, warm) {
  const C = CIN, asp = innerWidth / innerHeight, P = p.A.body.P, sd = C.sway || 1, sc = C.seed || 1; for (const q of players) inkMark(q, q === p ? 3 : !warm && q.team !== p.team && q.A && hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < 2.4 ? 2 : 0); const bm = ballMesh.material.userData.ink; ballMesh.layers.enable(5); if (bm) bm.value = 1; stage.ink.value = 1; ballMesh.position.copy(ball.pos); const rim = p.dunk ? p.dunk.rim : V3(BASKET_X, RIM_H, 0), R = scr(rim.x, rim.y, rim.z, asp), H = scr(P[0], P[1], P[2], asp), U = BN.UpperChest * 3, Ch = scr(P[U], P[U + 1], P[U + 2], asp), T = C.tr, rr = k => { const x = Math.sin((sc + k) * 127.1) * 43758.5; return x - Math.floor(x); };
  const path = j => { const L = []; for (let i = T.length - 1; i >= 0; i -= 2) { const f = T[i], q = scr(f[j * 3], f[j * 3 + 1], f[j * 3 + 2], asp); if (!L.length || hyp(q[0] - L[L.length - 1][0], q[1] - L[L.length - 1][1]) > 0.012) L.push(q); } return L; }, n = T.length, f0 = n > 8 ? T[n - 8] : null, h0 = f0 ? scr(f0[12], f0[13], f0[14], asp) : [H[0], H[1] - 0.05], mv = [H[0] - h0[0], H[1] - h0[1]], ml = hyp(mv[0], mv[1]) || 1;
  // Both baskets share the ink layer. Exclude the far hoop from this
  // exposure, even when looking down the whole court from the baseline.
  const farHoop=stage.hoops[rim.x>0?0:1].g, visible=farHoop.visible;
  farHoop.visible=false;
  try {
    return INKER.shot(camera, { light: inkLight, imp: R, mv: [mv[0] / ml * 0.30, mv[1] / ml * 0.30], seed: sc, team: PALETTE[S.colors[p.team]].ui, ball: 0xd9481c, exposure: 1.35, fine: 0.55, marks: I => {
    I.stamp('wash', lerp(Ch[0], R[0], 0.3) + (rr(1) - 0.5) * 0.5, 0.52 + (rr(2) - 0.5) * 0.2, 2.1, 1.75, rr(3) * 6.28, 0, 0.42); I.stamp('wash', H[0] - sd * 0.45, H[1] - 0.12, 1.2, 1.0, rr(4) * 6.28, 0, 0.30);
    const rs = 1.02 + rr(5) * 0.36; I.stamp('ring', lerp(Ch[0], R[0], 0.35), lerp(Ch[1], R[1], 0.25), rs, rs, rr(6) * 6.28, 0, 0.43, rr(7) < 0.5);
    I.ribbon('s1', path(4), u => 0.24 * (1 - 0.35 * u), 0, 0.72); for (const [j, k, w] of [[2, 's0', 0.085], [3, 's2', 0.075], [6, 's1', 0.10], [7, 's1', 0.09]]) I.ribbon(k, path(j), u => w * (1.1 - 0.5 * u), 0, 0.88); for (const j of p.dunk && p.dunk.two ? [0, 1] : [p.dunk && p.dunk.hand === 0 ? 0 : 1]) I.ribbon('s0', path(j), u => 0.12 * (1.05 - 0.45 * u), 0, 0.95); I.ribbon('s2', path(8), u => 0.10 * (1 - 0.4 * u), 0, 0.9);
    I.stamp('d2', R[0] + 0.02 * sd, R[1], .96, .82, rr(8) * 6.28, 0, .55); I.stamp('d0', R[0] - 0.12 * sd, R[1] + 0.10, .54, .46, rr(9) * 6.28, 0, .62); I.stamp('d1', H[0] - sd * 0.32, H[1] - 0.30, 0.55, 0.48, rr(10) * 6.28, 0, 0.85);
    for (let i = 0; i < 3; i++) { const a = rr(20 + i) * 6.28, r = 0.52 + rr(30 + i) * 0.4, x = lerp(Ch[0], R[0], 0.5) + Math.cos(a) * r * 1.3, y = 0.5 + Math.sin(a) * r * 0.62, z = 0.16 + rr(40 + i) * 0.22; I.stamp(['d1', 'd3', 'd2'][i], x, y, z * 1.14, z, a, 1, 0.92); } } });
  } finally {
    farHoop.visible=visible;
    ballMesh.layers.disable(5); if (bm) bm.value = 0; stage.ink.value = 0;
    for (const q of players) inkMark(q, 0);
  }
}
function inkFace(p) {
  const back = p.A.body.c.build?.parts && !params.has('originalCam') ? null : faceTurn(p), E = p.face && p.face.E, saved = E && E.map(v => v.clone()); if (E) { E[2].x = CIN.fx === 'yell' ? .91 : 1.16; E[0].x = E[0].y = 0; E[3].x = -0.3 * CIN.fs; E[3].y = 0.05; E[0].z = .15; E[1].x = -.75; E[1].y = .18; E[4].x = .8; E[4].y = .50; E[5].w = 1; } faceCam(p); const C = CIN, asp = innerWidth / innerHeight, sd = C.fs || 1, sc = C.seed + 9, rr = k => { const x = Math.sin((sc + k) * 127.1) * 43758.5; return x - Math.floor(x); }, hoop = stage.hoops[p.dunk && p.dunk.rim.x < 0 ? 0 : 1]; for (const q of players) inkMark(q, q === p ? 3 : 0); hoop.g.visible = false; stage.hoops[0].g.visible = false; stage.hoops[1].g.visible = false; headOf(p, _hd); const H = scr(_hd.x, _hd.y, _hd.z, asp);
  const id = INKER.shot(camera, { light: inkLight, imp: [H[0] + sd * 0.3, 0.2], mv: [sd * 0.2, 0.05], seed: sc, face: 1, team: PALETTE[S.colors[p.team]].ui, exposure: 1.40, fine: 0.56, marks: I => {
    // 大筆從肩後帶過，另一側保留宣紙空間。
    const x = a => asp*.5 + sd*a;
    I.stamp('wash', x(.46), .45, 1.35, 1.58, rr(1)*6.28, 0, .37);
    I.stamp('wash', x(-.65), .82, 1.34, .86, rr(2)*6.28, 0, .27);
    I.ribbon('s1', [[x(.2),.08],[x(.44),.245],[x(.73),.56],[x(.87),.74],[x(1.15),.90]],
      t => .048 + .28*(1.-t)*Math.sin(.6+2.2*t), 0, .87);
    I.stamp('d2', x(.69), .49, .60, .72, rr(3)*6.28, 0, .78);
    I.stamp('d3', x(-.51), .2, .28, .43, rr(4)*6.28, 0, .74);
  } });
  stage.hoops[0].g.visible = stage.hoops[1].g.visible = true; for (const q of players) inkMark(q, 0); back?.(); if (E) E.forEach((v, i) => v.copy(saved[i])); return id;
}
// 畫面最後一步：該作畫時作畫，再把水墨蓋上去
function cineDraw() {
  const C = CIN, p = C.p; if (!p) return; if (C.need === 1) { C.i1 = inkBody(p); C.need = 0; } else if (C.need === 2) { updateFaces(1 / 30); C.i2 = inkFace(p); C.need = 0; }
  const f = v => v < 0.05 ? 1 : 0; if (C.st === 'ink1') { INKER.draw(C.i1, smooth(-0.02, 0.13, C.t) * 1.05, 0, 1.0 + 0.055 * smooth(0, 0.5, C.t) + 0.05 * Math.exp(-C.t * 26), f(C.t), 0.5, 0.6); C.cover = C.t > 0.2; } else if (C.st === 'ink2') { INKER.draw(C.i2, 1.2, 0, 1.0 + 0.05 * C.t / 0.48 + 0.10 * Math.exp(-C.t * 24), 0, 0.5, 0.5); C.cover = true; } else if (C.st === 'back') { C.cover = false; if (C.t < 0.3) INKER.draw(C.full ? C.i2 : C.i1, smooth(0, 0.28, C.t) * 1.05, 1, 1.06, 0); }
}
addEventListener('pointerdown', () => { if (CIN.p && ['ink1', 'ink2', 'back'].includes(CIN.st) && CIN.T > 0.2) CIN.skip = true; }, true);


// ================= 個人賽、練習、教學 =================
const RACK_UV = [[1.0, 7.05], [5.3, 5.3], [7.6, 0], [5.3, -5.3], [1.0, -7.05]], racks = [];
const showShotLabel = (t, good) => { if (['three', 'dunk', 'practice', 'tutorial'].includes(S.mode)) say(t, 1); };
function buildRacks() {
  if (racks.length) return; const metal = new THREE.MeshStandardMaterial({ color: 0xaab2bb, metalness: 0.85, roughness: 0.3 }), money = ballMaterial([0xc62828, 0xf4f4f4, 0x1d3f91]);
  for (let i = 0; i < 5; i++) { const g = new THREE.Group(); for (const z of [-0.09, 0.09]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.42, 8).rotateZ(Math.PI / 2), metal); b.position.set(0, 0.78, z); g.add(b); } for (const x of [-0.68, 0.68]) for (const z of [-0.2, 0.2]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.8, 8), metal); l.position.set(x, 0.4, z * 0.8); g.add(l); }
    const balls = []; for (let k = 0; k < 5; k++) { const b = new THREE.Mesh(ballMesh.geometry, k === 4 ? money : ballMesh.material); b.position.set(-0.54 + k * 0.27, 0.87, 0); b.rotation.set(k, k * 2, 0); b.castShadow = true; g.add(b); balls.push(b); } g.userData.balls = balls; g.visible = false; g.traverse(o => o.castShadow = true); scene.add(g); racks.push(g); }
}
function soloSetup(p) {
  p.A.an.reaction?.reset();
  syncSweat(p.A);
  S.goal = null;
  for (const q of [...roster[0], ...roster[1]]) {
    q.hidden=q!==p; q.onCourt=q===p; q.walkTo=q.action=q.post=q.oop=q.queue=null;
    if(!q.A)continue;
    const an=q.A.an;
    if(an.act)an.endAct();
    q.A.drop();clearBenchPose(q);an.hipY=0;
    // Restarting skips the normal endHang fade. Clear its full-body
    // pose together with the anchor, even for a now-benched player.
    an.over=an.pinFn=an.pin=null;
  }
  for (const s of staff) s.hidden=true;
  p.dunk = p.unhook = p.A.an.pinFn = p.A.hook = p.A.rim = p.A.fix = null;
  p.A.reach.fill(null); p.A.hands = null; p.A.fixU = 0;
  p.mv = p.sbk = p.pre = p.buf = p.appr = p.lupick = p.dkpick = p.follow = p.lastMove = null;
  p.moveCD = p.burstT = p.tapT = p.spinQ = p.lastMoveT = p.combo = 0;
  p.idx = 1; p.sta = 1; p.moveOn = 0; teams[0] = [p]; teams[1] = []; players = [p]; ctrl = p; S.attack = [1, -1]; S.poss = 0; S.fc = true; S.ft = null; S.ib = null; S.highlight = null; p.ftSpot = null; p.scripted = null;
  $('title').classList.remove('show'); $('brk').classList.remove('show'); $('hud').classList.add('show'); document.body.classList.add('solo'); document.body.classList.toggle('solo3', S.mode === 'three'); $('chud').style.display = 'block'; CAM.cut = true;
}
function giveSoloBall(p) { ball.state = 'held'; ball.holder = p; ball.shot = null; ball.pass = null; ball.vel.set(0, 0, 0); ball.missed = false; ball.rimTouched = false; p.holdT = 0; p.drib = false; p.usedDrib = false; const c = chest(p); if (ball.pos.y < 0 || c.distanceTo(ball.pos) > 1.2) ball.pos.copy(c); p.A.take(ball.pos.x, ball.pos.y, ball.pos.z, 'hold'); }
const tutRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.75, 40), new THREE.MeshBasicMaterial({ color: 0x5dd36b, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false })); tutRing.rotation.x = -Math.PI / 2; tutRing.position.y = 0.02; tutRing.visible = false; scene.add(tutRing);
const TUT = [
  { v: 0, text: '來，我教你怎麼玩。左下角那個搖桿可以移動，先走到地上那個綠色圈圈。', ring: [6.0, 3.5], done: (p, t) => t.atRing },
  { v: 1, text: '很好！右邊只有三顆按鍵。按住「球鞋」再推搖桿，就可以跑比較快。跑到下一個圈圈看看。', ring: [9.5, -4.0], done: (p, t) => t.atRing && t.sprinted },
  { v: 2, text: '放開搖桿，點一下「球鞋」，就是胯下換手。連點的話，兩隻腳會輪流往前，球一直從胯下換手。試試看。', done: (p, t) => t.ev.xover },
  { v: 3, text: '快點「球鞋」的時候推搖桿，招式就不一樣。左右，是換手往那邊切。左下、右下，是從胯下過。正下，是從背後過。正上，是停一下騙他。左上、右上，是往後退一步。推著方向連點兩下，是轉身。隨便做一招看看。', done: (p, t) => t.ev.move },
  { v: 4, text: '來練投籃。按住「籃球」，球舉到最高、快要出手的時候放開，也就是綠色那一塊，就是完美出手。投一次看看。', ring: [4.6, 0], done: (p, t) => t.ev.perfect },
  { v: 5, text: '綠色那一塊會變寬變窄。離籃框越遠、守你的人越近，就越窄。上籃也一樣有綠色。跑到三分線外面，投進一球。', ring: [8.0, 0], done: (p, t) => t.ev.three },
  { v: 'fake', text: '「籃球」點一下就放開，是假裝要投，守你的人可能會被騙起來。試一次看看。', ring: [6.6, 0], done: (p, t) => t.ev.fake },
  { v: 6, text: '往籃框跑，靠近的時候按「籃球」，就是上籃。進一球看看。', ring: [7.0, -3.0], done: (p, t) => t.ev.layup },
  { v: 7, text: '按住「球鞋」往籃框衝，快到的時候手指直接滑到「籃球」，就是灌籃。灌一個來看看。', ring: [8.0, 2.5], done: (p, t) => t.ev.dunk },
  { v: 8, text: '往籃框切，按「籃球」上籃。球還沒出手之前，再點一次「籃球」或「球鞋」，可以把球收回來再放。試一次拉桿。', done: (p, t) => t.ev.clutch },
  { v: 9, text: '沿著底線切進去，靠近籃框的時候，搖桿往籃框另外一邊推，再按「籃球」，就是反手上籃。試一次看看。', ring: [1.2, 4.0], done: (p, t) => t.ev.reverse },
  { v: 10, text: '好，教完了！防守也是這三顆。「籃球」是跳起來蓋火鍋、搶籃板，「手掌」是抄球，按住「球鞋」是貼著他守。想再練的話，主畫面有「練習」可以選。', done: (p, t) => t.t > 5 },
];
function tutEv(k) { if (S.tut) S.tut.ev[k] = true; }
function tutStep(i) { const t = S.tut; t.i = i; t.t = 0; t.ev = {}; t.atRing = false; t.sprinted = false; const st = TUT[i]; t.text = st.text; cast(['tut.' + (st.v ?? i)], { pri: 6.5, ttl: 3, v: 'A', txt: st.text }); if (st.ring) { const w = toWorld(0, st.ring[0], st.ring[1]); tutRing.position.set(w.x, 0.02, w.z); tutRing.visible = true; } else tutRing.visible = false; }
function startPractice(tutorial) {
  pbpReset(); booth(true); if (tutorial) voLoad('A_t');
  S.mode = tutorial ? 'tutorial' : 'practice'; const p = roster[0][2]; soloSetup(p); $('chud').style.display = 'none'; const w = toWorld(0, 8.0, 0); setPos(p, w.x, w.z, Math.atan2(BASKET_X - w.x, -w.z)); ball.pos.set(0, -5, 0); giveSoloBall(p); S.phase = 'practice'; S.pr = { idle: 0, ret: null, makes: 0 }; S.tut = null;
  if (tutorial) { S.tut = { i: 0, t: 0, ev: {} }; tutStep(0); } else cast(['prac'], { pri: 6, ttl: 3 });
}
function practiceScored() { const sh = ball.shot; if (!sh || S.pr.counted === sh) return; S.pr.counted = sh; relaxAfterScore(); showGoal(S.attack[sh.team], sh.three ? 3 : 2); sfx.swish(netKind(sh),ball,camera); if (ball.hRec) ball.hRec.made = true; if (sh.kind === 'dunk') buzz(60); if (sh.three) tutEv('three'); if (sh.kind === 'layup') tutEv('layup'); if (sh.kind === 'dunk') tutEv('dunk'); }
function updatePractice(dt) {
  // 練習、教學時收過球（例如做完假動作）站一下就能重新運球，不會卡在原地跑不了
  { const q = ctrl; if (ball.holder === q && q.usedDrib && !q.action && !q.appr && !q.queue) { if ((S.pr.still = (S.pr.still || 0) + dt) > 0.45) { q.usedDrib = false; S.pr.still = 0; } } else S.pr.still = 0; }
  const p = ctrl, pr = S.pr; if (ball.holder === p) { if (inp.b1Down && !p.action && !p.appr) startShot(p);
    userMove(p, dt); } else if (ball.holder !== p && inp.b1Down && canAct(p)) tryRebound(p, true); updatePlayers(dt);
  if (pr.ret) { const R = pr.ret; R.t += dt; const u = Math.min(1, R.t / R.T), to = chest(p); ball.pos.lerpVectors(R.from, to, u); ball.pos.y += Math.sin(u * Math.PI) * 1.2; if (u >= 1) { pr.ret = null; giveSoloBall(p); } }
  else { stepBall(dt); if (ball.holder !== p && ball.state !== 'pass' && !p.action) { const grab = ball.state !== 'shot' && hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) < 0.6 && ball.pos.y < 2.3; if (grab) giveSoloBall(p); else { const settled = ball.pos.y < 0.5 || Math.abs(ball.pos.x) > HX || Math.abs(ball.pos.z) > HZ; pr.idle = settled ? pr.idle + dt : 0; if (pr.idle > 0.9) { pr.idle = 0; ball.state = 'dead'; ball.vel.set(0, 0, 0); pr.ret = { from: ball.pos.clone(), t: 0, T: 0.75 }; } } } }
  const t = S.tut; if (!t) return; t.t += dt; if (tutRing.visible) { tutRing.material.opacity = 0.55 + Math.sin(t.t * 5) * 0.25; if (hyp(p.pos.x - tutRing.position.x, p.pos.z - tutRing.position.z) < 0.8) t.atRing = true; } if (p.sprint) t.sprinted = true; if (t.i === 1 && !t.sprinted) t.atRing = false;
  if (t.wait > 0) { t.wait -= dt; if (t.wait <= 0) { if (t.i + 1 < TUT.length) tutStep(t.i + 1); else tutDone(); } return; } if (TUT[t.i].done(p, t)) { sfx.cheer(0.4); if (t.i + 1 < TUT.length) cast(['good'], { pri: 7, ttl: 1 }); t.wait = 1.6; tutRing.visible = false; }
}
function tutDone() { S.tut = null; $('sub').className = ''; S.mode = 'practice'; $('brkTitle').textContent = '教學完成'; $('brkSub').textContent = '接下來可以自由練習，或回主畫面開始比賽'; $('brkStats').innerHTML = ''; $('brkBtn').textContent = '自由練習'; $('brkBtn2').style.display = ''; S.practiceDone = true; $('brk').classList.add('show'); }
function startThree() {
  S.mode = 'three'; pbpReset(); booth(true); buildRacks(); const p = roster[0][1]; soloSetup(p); S.c3 = { rack: 0, k: 0, t: 60, score: 0, wait: 0, moving: false, intro: 2.2 };
  RACK_UV.forEach(([u, v], i) => { const w = toWorld(0, u + 0.35, v), a = Math.atan2(w.x - BASKET_X, w.z), r = racks[i], sd = 1; r.visible = true; r.position.set(w.x + Math.cos(a) * 1.05 * sd, 0, w.z - Math.sin(a) * 1.05 * sd); r.rotation.y = a + Math.PI / 2; r.userData.balls.forEach(b => b.visible = true); });
  const w = toWorld(0, ...RACK_UV[0]); setPos(p, w.x, w.z, Math.atan2(BASKET_X - w.x, -w.z)); ball.pos.set(0, -5, 0); giveSoloBall(p); racks[0].userData.balls[0].visible = false; S.phase = 'contest3'; cast(['c3go'], { pri: 6, ttl: 3 });
}
function contest3Next() { const c = S.c3, p = ctrl; c.k++; if (c.k >= 5) { c.k = 0; c.rack++; if (c.rack >= 5) return endContest(); c.moving = true; p.scripted = toWorld(0, ...RACK_UV[c.rack]); ball.state = 'dead'; ball.holder = null; ball.pos.set(0, -5, 0); return; } rackBall(p); }
function rackBall(p) { const c = S.c3, b = racks[c.rack].userData.balls[c.k], v = V3(); b.getWorldPosition(v); b.visible = false; const f = chest(p); ball.pos.copy(v.lerp(f, 0.55)); giveSoloBall(p); }
function updateContest3(dt) {
  const c = S.c3, p = ctrl; if (c.intro > 0) { c.intro -= dt;  updatePlayers(dt); stepBall(dt); return; } c.t -= dt; if (c.t <= 0) { c.t = 0; return endContest(); }
  if (c.moving) { const tg = p.scripted; if (hyp(tg.x - p.pos.x, tg.z - p.pos.z) < 0.35 && speedOf(p) < 0.9) { c.moving = false; p.scripted = null; rackBall(p); } }
  else if (ball.holder === p && !p.action) { const face = Math.abs(wrap(p.facing - dirTo(p, BASKET_X, 0))) < 0.5; if ((inp.b1Down || (AUTO && p.holdT > 0.4)) && face) startShot(p); }
  else if (ball.state === 'shot' || ball.state === 'loose') { c.wait += dt; if ((c.scoredThis || c.wait > (ball.shot?.flight && !ball.missed ? 3 : 1.5) || (ball.missed && ball.pos.y < 2.4)) && !p.action) { c.wait = 0; c.scoredThis = false; contest3Next(); } }
  updatePlayers(dt); stepBall(dt);
}
function contest3Scored() { const c = S.c3; if (c.scoredThis) return; const pts = c.k === 4 ? 2 : 1; c.score += pts; c.scoredThis = true; relaxAfterScore(); showGoal(1, pts); sfx.swish(netKind(ball.shot),ball,camera); sfx.cheer(pts === 2 ? 0.8 : 0.4); buzz(20); if (pts === 2) cast(['c3ball'], { pri: 6, ttl: 0.6 }); else cast(['in3', 'good'], { pri: 5, ttl: 0.2, pr: 0.35, cd: 4 }); }
function startDunk() { S.mode = 'dunk'; pbpReset(); booth(true); const p = roster[0][2]; soloSetup(p); S.cd = { n: 0, total: 0, style: 'two', state: 'ready', t: 0, results: [] }; resetDunker(p); S.phase = 'contestD'; cast(['cdgo'], { pri: 6, ttl: 3 }); }
function resetDunker(p) { const w = toWorld(0, 9.2, rand(-2.5, 2.5)); if (p.A.an.act) p.A.an.endAct(); p.A.an.over = p.A.an.pinFn = p.A.an.pin = null; p.A.reach[0] = p.A.reach[1] = null; p.action = null; p.dunk = null; p.released = false; setPos(p, w.x, w.z, Math.atan2(BASKET_X - w.x, -w.z)); ball.pos.set(0, -5, 0); giveSoloBall(p); S.cd.state = 'ready'; S.cd.t = 0; CAM.cut = true; }
function contestTakeoff(p,c) {
  if (distB(p)<1.9) {
    standDunk(p);
    // Grade the finish actually attempted, even on a late press.
    c.style=p.dunk?.two?'two':'one';
  } else runDunk(p);
}
function updateDunk(dt) {
  const c = S.cd, p = ctrl; c.t += dt;
  if (c.state === 'ready') {
    if (inp.b4Down) {
      c.style = dunkOrder[(dunkOrder.indexOf(c.style) + 1) % dunkOrder.length];
      const [txt,,form]=DUNKS[c.style],voice=dunkVoice.indexOf(dunkStyle[form]);
      cast(['sty.'+voice], { pri: 5, ttl: 0.4, txt });
    }
    if (inp.b1Down && ball.holder === p && !p.action) {
      const d = distB(p), sp = speedOf(p);
      if (d > 5.2) cast(['cdfar'], { pri: 5, ttl: 0.5, cd: 2 });
      else {
        c.quality = (d >= 2.6 && d <= 4.6 ? 0.4 : d < 1.8 ? -0.8 : -0.1) + clamp((sp - 4.0) * 0.2, -0.6, 0.4);
        p.forceStyle = c.style;
        p.forceMake = d >= 1.4 && Math.random() < (c.style === '360' ? 0.82 : c.style === 'windmill' ? 0.88 : 0.95);
        // The contest uses the same last bounce as a full-court drive.
        if(p.A.bl.fly)p.queue={fn:()=>contestTakeoff(p,c),t:.52,power:true};
        else contestTakeoff(p,c);
        c.state = 'air'; c.t = 0;
      }
    }
  }
  else if (c.state === 'air') { if (c.t > 1.8 && !p.action && (ball.state !== 'shot' || ball.pos.y < 1.5)) judgeDunk(c.made); } else if (c.state === 'judge' && c.t > 3.2) { $('judges').classList.remove('show'); if (c.n >= 3) return endContest(); resetDunker(p); }
  updatePlayers(dt); stepBall(dt);
}
function contestDScored() { if (S.cd.state === 'air' && !S.cd.made) { S.cd.made = true; relaxAfterScore(); sfx.swish('dunk',ball,camera); buzz(60); } }
function judgeDunk(made) {
  const c = S.cd; c.n++; c.state = 'judge'; c.t = 0; const base = DUNKS[c.style][1], scores = made ? Array.from({ length: 5 }, () => Math.round(clamp(base + c.quality + rand(-0.8, 0.8), 6, 10))) : [0, 0, 0, 0, 0], sum = scores.reduce((a, b) => a + b, 0); c.total += sum; c.made = false; c.results.push(sum);
  $('judges').innerHTML = `<div class="jt">${made ? DUNKS[c.style][0] : '沒灌進'}</div><div class="jc">${scores.map(v => `<b class="${v === 10 ? 'ten' : ''}">${v}</b>`).join('')}</div><div class="js">${sum} 分</div>`; $('judges').classList.add('show'); if (made) { sfx.cheer(sum >= 45 ? 1 : 0.6); stage.cheer(sum >= 45 ? 1 : 0.5); } else sfx.groan();
}
function endContest() {
  const three = S.mode === 'three'; if (three) cast(['c3end'], { pri: 7, ttl: 2 }); const score = three ? S.c3.score : S.cd.total, key = three ? 'best3' : 'bestD', best = Math.max(store.get(key, 0), score); store.set(key, best); const lv = [0.85, 1, 1.12][S.diff], rivals = three ? [0, 1, 2].map(() => Math.round(rand(13, 22) * lv)) : [0, 1, 2].map(() => Math.round(rand(110, 135) * lv)), all = [{ n: `你（${ctrl.name}）`, s: score, me: true }, ...rivals.map((s, i) => ({ n: `對手 ${i + 1}`, s }))].sort((a, b) => b.s - a.s), rank = all.findIndex(x => x.me) + 1;
  S.phase = 'over'; S.contestOver = true; racks.forEach(r => r.visible = false); $('brkTitle').textContent = rank === 1 ? `🏆 ${three ? '三分大賽' : '灌籃大賽'}冠軍！` : `${three ? '三分大賽' : '灌籃大賽'}　第 ${rank} 名`; $('brkSub').textContent = `你的分數 ${score}　個人最佳 ${best}`;
  $('brkStats').innerHTML = '<table class="tm">' + all.map((x, i) => `<tr><th>${i + 1}</th><td style="text-align:left${x.me ? ';color:#ffd34d;font-weight:800' : ''}">${x.n}</td><td>${x.s}</td></tr>`).join('') + '</table>'; $('brkBtn').textContent = '再來一次'; $('brkBtn2').style.display = 'inline-block'; $('brk').classList.add('show'); sfx.buzzer(); if (rank === 1) sfx.cheer(1);
}
function updateContestHUD() {
  const el = $('chud'); let h = '';
  if (S.mode === 'three' && S.c3) { const c = S.c3, dots = RACK_UV.map((_, i) => '<span class="rk">' + [0, 1, 2, 3, 4].map(k => `<i class="${i < c.rack || (i === c.rack && k < c.k) ? 'used' : ''}${k === 4 ? ' money' : ''}"></i>`).join('') + '</span>').join(''); h = `<b>三分大賽</b>　剩 <b class="${c.t < 10 ? 'warn' : ''}">${c.t.toFixed(1)}</b> 秒　分數 <b>${c.score}</b><div>${dots}</div>`; }
  else if (S.mode === 'dunk' && S.cd) { const c = S.cd; h = `<b>灌籃大賽</b>　第 ${Math.min(3, c.n + 1)} / 3 次　總分 <b>${c.total}</b><div>招式：<b>${DUNKS[c.style][0]}</b>（快點「球鞋」換動作，衝向籃框按「籃球」起跳）</div>`; } if (el._h !== h) { el._h = h; el.innerHTML = h; }
}
function exitSolo() {
  document.body.classList.remove('solo', 'solo3'); $('chud').style.display = 'none'; $('judges').classList.remove('show'); $('brkBtn2').style.display = 'none'; racks.forEach(r => r.visible = false);
  for (const q of [...roster[0], ...roster[1]]) { q.hidden = false; q.scripted = null; q.forceStyle = null; q.forceMake = null; } for (const s of staff) s.hidden = false; S.contestOver = false; S.c3 = null; S.cd = null; S.pr = null; S.tut = null; tutRing.visible = false; $('sub').className = '';
}

// A live fast break with a stationary starting whistle. After the first
// input the ordinary 5v5 decision, release, defence and scoring code runs.
let lobReady = false;
function endLobBreak() {
  lobReady=false;
  $('lobStart').hidden=$('lobReset').hidden=true;
  document.body.classList.remove('lobReady','lobPractice');
}
function startLobBreak() {
  S.mode = 'game';
  newGame();
  unpose();
  S.phase = 'live';
  S.poss = 0;
  S.fc = true;
  S.shotClock = 22;
  S.screen = [null, null];
  S.trans = null;
  const [handler,,,,roller] = teams[0];
  const spots = [[4.4,-2.6],[1.8,5.6],[.3,-5.9],[-2,1.9],[9.9,1.3],
                 [2.2,-1.5],[.2,4.6],[-1.6,-4.7],[-3.7,.1],[3.6,2.6]];
  players.forEach((p,i) => {
    p.act=p.dunk=p.buf=p.sbk=p.pre=p.passTo=null;
    p.A.rim=p.A.fix=null;
    p.A.an.fall=null;
    const [x,z]=spots[i];
    setPos(p,x,z,p===roller?-1.9:1.57);
  });
  ball.pos.set(4.65,1.32,-2.6);
  ball.shot=ball.pass=null;
  ball.missed=false;
  ctrl=handler;
  giveBall(handler,'pass');
  for(let i=0;i<12;i++)update(1/60);
  lobReady=true;
  document.body.classList.add('lobReady','lobPractice');
  $('lobStart').hidden=false;
  $('lobReset').hidden=false;
  updateHUD();
}


// ================= 設定 =================
function applySettings() {
  document.documentElement.style.setProperty('--bs', SET.size);
  document.body.classList.toggle('lefty', SET.lefty);
  const def = { b1: [6, 24], b2: [118, 26], b3: [30, 134] };
  for (const id of ['b1', 'b2', 'b3']) {
    const el = $(id); const [x, y] = SET.pos[id] || def[id];
    el.style.bottom = y + 'px';
    if (SET.lefty) { el.style.left = `calc(max(18px, env(safe-area-inset-left)) + ${x}px)`; el.style.right = 'auto'; }
    else { el.style.right = `calc(max(18px, env(safe-area-inset-right)) + ${x}px)`; el.style.left = 'auto'; }
  }
  const joyEl = $('joy'); if (SET.lefty) { joyEl.style.right = 'calc(max(20px, env(safe-area-inset-right)) + 10px)'; joyEl.style.left = 'auto'; } else { joyEl.style.right = ''; }
  document.querySelectorAll('#setp .opt').forEach(g => { const k = g.dataset.s, cur = k === 'caster' ? (SET.voice ? (SET.caster === 'A' ? 'A' : 'R') : 'off') : String(k === 'lefty' || k === 'vib' ? +SET[k] : SET[k]); g.querySelectorAll('button').forEach(b => b.classList.toggle('on', cur === b.dataset.v)); });
}
document.querySelectorAll('#setp .opt').forEach(g => g.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const k = g.dataset.s;
  if (k === 'caster') { SET.voice = b.dataset.v !== 'off'; if (SET.voice) SET.caster = b.dataset.v; else castReset(); } else SET[k] = k === 'size' ? +b.dataset.v : (k === 'lefty' || k === 'vib') ? b.dataset.v === '1' : b.dataset.v;
  if(k==='view')CAM.cut=true;
  store.set('settings', SET); applySettings(); if (k === 'caster') booth(['three', 'dunk', 'practice', 'tutorial'].includes(S.mode)); if (k === 'quality') { resK = 1; DYN.off = MANUAL || params.has('pr'); DYN.wait = 2; DYN.prev = DYN.bad = DYN.good = DYN.n = DYN.t = 0; DYN.light = false; DYN.last = DYN.hold = DYN.span = 0; applyQuality(); }
}));
const openSet = () => { $('setp').classList.add('show'); applySettings(); };
$('setBtn').addEventListener('click', openSet); $('setBtn2').addEventListener('click', () => { $('pause').classList.remove('show'); openSet(); });
$('setClose').addEventListener('click', () => { $('setp').classList.remove('show'); if (S.paused) $('pause').classList.add('show'); });
$('resetPos').addEventListener('click', () => { SET.pos = {}; store.set('settings', SET); applySettings(); });
$('editBtn').addEventListener('click', () => { $('setp').classList.remove('show'); document.body.classList.add('edit'); $('hud').classList.add('show'); });
$('editDone').addEventListener('click', () => { document.body.classList.remove('edit'); store.set('settings', SET); if (S.phase === 'title') $('hud').classList.remove('show'); openSet(); });
// 編輯模式：拖曳按鈕
let drag = null;
for (const id of ['b1', 'b2', 'b3']) $(id).addEventListener('pointerdown', e => {
  if (!document.body.classList.contains('edit')) return;
  e.stopImmediatePropagation(); drag = { id, pid: e.pointerId }; $(id).setPointerCapture?.(e.pointerId);
}, true);
addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.pid) return;
  const el = $(drag.id), w = el.offsetWidth, h = el.offsetHeight;
  const x = SET.lefty ? e.clientX - w / 2 - 18 : innerWidth - e.clientX - w / 2 - 18, y = innerHeight - e.clientY - h / 2;
  SET.pos[drag.id] = [clamp(Math.round(x), 0, innerWidth - w - 20), clamp(Math.round(y), 0, innerHeight - h - 10)]; applySettings();
});
addEventListener('pointerup', e => { if (drag && e.pointerId === drag.pid) drag = null; });
applySettings();
$('helpBtn').addEventListener('click', () => { for (const n of [1, 2, 3]) { const i = document.querySelector('.k' + n); if (!i.firstChild) i.appendChild($('b' + n).querySelector('svg').cloneNode(true)); } $('helpBox').classList.toggle('show'); });

// ================= 選單、開始比賽 =================
let READY = false, ALLIN = false;   // ALLIN：板凳、教練、啦啦隊、吉祥物都到齊了
// 按開始時人還沒到齊：先等一下再切進球場，不會有人憑空冒出來
function whenIn(fn) {
  if (ALLIN) return fn(); const el = $('wait'), t0 = performance.now(); if (el.classList.contains('show')) return; el.classList.add('show'); const go = () => { if (ALLIN || performance.now() - t0 > 12000) { el.classList.remove('show'); fn(); } else setTimeout(go, 120); }; go();
}
function startMode() { if (S.mode === 'three') startThree(); else if (S.mode === 'dunk') startDunk(); else if (S.mode === 'practice' || S.mode === 'tutorial') startPractice(S.mode === 'tutorial'); else { if (S.mode === 'series' && !S.series) S.series = store.get('series', null) || { wins: [0, 0], game: 1 }; whenIn(newGame); } }
function applyTeamColors() {
  for (let t = 0; t < 2; t++) { const c = PALETTE[S.colors[t]]; Object.assign(TEAM_INFO[t], { name: CLUBS[S.clubs[t]].name, color: c.color, dark: c.dark, num: c.num, trim: c.trim });
    for (const p of roster[t]) if (p.A) { const j = jerseyOf(p), u = p.A.body.mat.userData.u; u.uPri.value.copy(j.pri); u.uTrim.value.copy(j.trim); numberTexture(p.numTex, CLUBS[p.club].city, p.en, p.num, j.num, j.edge); } }
  PROPS.pomMat.color.set(PALETTE[S.colors[0]].color); for (const s of staff) if (s.A && s.team >= 0) { const c = PALETTE[S.colors[s.team]], u = s.A.body.mat.userData.u; u.uPri.value.set(c.color); u.uTrim.value.set(c.trim); }
  for (let t = 0; t < 2; t++) { document.querySelector('#board .t' + t).style.setProperty('--tc', PALETTE[S.colors[t]].ui); $('tn' + t).textContent = TEAM_INFO[t].name; document.documentElement.style.setProperty('--c' + t, PALETTE[S.colors[t]].ui); }
  if (stage) stage.setTeams(PALETTE[S.colors[0]], PALETTE[S.colors[1]]);
}
function newGame() {
  stage.clearRibbon();
  S.hornQuarter=0;
  S.behindUntil.fill(0);
  if(ball.swipes)ball.swipes.length=0;
  rally.reset();
  for(const g of BLQ.pairs)pairEnd(g);
  BLQ.pairs.length=BLQ.hist.length=0;
  for(const squad of roster)for(const p of squad){
    p.A?.an.reaction?.reset();
    // gameT starts at zero. An old reach timestamp can otherwise
    // turn the decay of the repeat-steal penalty into exponential growth.
    p.reachN=p.stealCD=0;p.reachAt=p.digAt=-99;
    // A new game can start while someone is still reaching for a
    // rebound. Those palm targets belong to the old court coordinates.
    if(p.A){
      p.A.reach[0]=p.A.reach[1]=null;
      p.A.rw.fill(0);p.A.boardTime=-99;
      p.A.passClip=p.A.passFinish=null;p.A.passTail=0;
    }
    p.blh=p.blq=p.blOn=p.lookQ=p.emo=p.chat=null;
    if(p.A)syncSweat(p.A);
  }
  endLobBreak();
  exitSolo(); S.attack = [1, -1]; S.score = [0, 0]; S.quarter = 1; S.clock = S.qlen; S.shotClock = 24; S.pendingEnd = false; S.pendingFT = null; S.ft = null; S.ib = null; S.replay = null;
  S.teamFouls = [0, 0]; S.lateFouls = [0, 0]; S.timeouts = [7, 7]; S.periodTO=0; S.toAdvance=false; S.gameT = 0; S.lastReplay = -99; S.run = [0, 0]; S.aiTOused = false; S.subQueue = []; S.subAt=null; S.trap = null; S.trapAt = 0; S.want = S.freeAt = S.valve = null; S.boxD = null; for (const L of roster) for (const p of L) { p.wantAt = p.gg = p.outAt = p.rsp = null; p.opT = 0; } S.highlight = null; S.keepAfterFT = null; S.play[1] = 'motion'; S.defense[1] = 'man'; coachStart(); S.tacBy = [false, false]; S.runClock = false;
  S.shots = []; S.stats = [0, 1].map(() => ({ fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, reb: 0, stl: 0, blk: 0, tov: 0, pf: 0 }));
  for (let t = 0; t < 2; t++) roster[t].forEach((p, i) => { p.onCourt = i < 5; p.idx = i < 5 ? p.role : -1; p.chair = -1; p.walkTo = null; p.sta = 1; p.hotN = 0; p.st = newStats(); p.lastDunk=null; p.ftSpot = null; p.scripted = null; p.oop = null; p.post = null; clearBenchPose(p); if (p.A) { if (p.A.an.act) p.A.an.endAct(); p.A.an.hipY = 0; p.A.an.hipC = 0; p.A.an.ov = null; } });
  rebuildLists(); REC.f.length = 0; $('title').classList.remove('show'); $('brk').classList.remove('show'); $('hud').classList.add('show'); CAM.cut = true; for (const p of players) p.action = null; if (AUTO || LINK.host) startTipoff(); else { placeTeams(); startIntro(); }
}
function titleScene() { leaveShowcase(); endLobBreak(); S.phase = 'title'; placeTeams(); for (let t = 0; t < 2; t++) teams[t].forEach((p, i) => { setPos(p, (t ? TX : -TX) + (t ? [.78,-.92,-.25,-1.86,2.04] : [-.90,.78,-.25,2.04,-1.86])[i], [2.08, 2.12, 2.84, 1.27, 1.18][i], [0.10, -0.08, 0, -0.16, 0.16][i] * (t ? -1 : 1)); p.facing0 = p.facing; p.intro = 'ui'; clearBenchPose(p); }); ball.state = 'dead'; ball.holder = null; ball.pos.set(0, -5, 0); setPos(referee, 0, -5, 0); CAM.cut = true; updateCamera(0); }
function togglePause() {
  if (LINK.guest) { $('pause').classList.add('guest'); $('pause').classList.toggle('show'); return; } $('pause').classList.remove('guest');
  if (['title', 'over', 'break', 'timeout', 'intro', 'replay'].includes(S.phase)) return; S.paused = !S.paused; const solo = ['three', 'dunk', 'practice', 'tutorial'].includes(S.mode);
  $('callTO').style.display = $('lineup').style.display = $('boxBtn').style.display = solo ? 'none' : ''; $('pause').classList.toggle('show', S.paused); if (S.paused) { $('callTO').disabled = !canUserTimeout(); $('callTO').textContent = `叫暫停（剩 ${S.timeouts[0]} 次）`; }
}
S.series = store.get('series', null);
function renderColorOpts() {
  for (const k of ['c0', 'c1']) {
    const g = document.querySelector(`.opt[data-k="${k}"]`); const t = k === 'c0' ? 0 : 1;
    g.querySelectorAll('button').forEach(b => { b.classList.toggle('on', +b.dataset.v === S.colors[t]); b.disabled = +b.dataset.v === S.colors[1 - t]; });
  }
  const m = { game: '開始比賽', series: S.series && (S.series.wins[0] || S.series.wins[1]) ? `繼續系列賽（${S.series.wins[0]}:${S.series.wins[1]}）` : '開始系列賽', three: '開始三分大賽', dunk: '開始灌籃大賽', practice: '開始練習', tutorial: '開始教學' };
  $('start').textContent = m[S.mode];
  document.querySelectorAll('.opt[data-k="q"], .opt[data-k="c1"]').forEach(g => g.style.display = ['three', 'dunk', 'practice', 'tutorial'].includes(S.mode) ? 'none' : '');
}
document.querySelectorAll('.opt[data-k]').forEach(g => {
  if (g.dataset.k === 'c0' || g.dataset.k === 'c1') g.insertAdjacentHTML('beforeend', PALETTE.map((c, i) => `<button class="sw" data-v="${i}" style="background:${c.ui}" title="${c.name}"></button>`).join(''));
  g.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const k = g.dataset.k;
    if (k === 'c0' || k === 'c1') { S.colors[k === 'c0' ? 0 : 1] = +b.dataset.v; store.set('colors', S.colors); renderColorOpts(); if (READY) applyTeamColors(); return; }
    g.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on');
    if (k === 'q') S.qlen = +b.dataset.v * 60; else if (k === 'm') S.mode = b.dataset.v; else if (k === 'd') S.diff = +b.dataset.v;
    renderColorOpts();
  });
});
renderColorOpts();
$('start').addEventListener('click', () => {
  if (!READY) return; applyTeamColors();
  try { if ('speechSynthesis' in window) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } } catch (e) { }
  initAudio();
  if (matchMedia('(pointer:coarse)').matches && !isFull()) goFullscreen(false);
  startMode();
});
$('brkBtn2').addEventListener('click', () => { $('brk').classList.remove('show'); exitSolo(); $('hud').classList.remove('show'); S.phase = 'title'; $('title').classList.add('show'); rebuildAfterSolo(); });
function rebuildAfterSolo() { for (let t = 0; t < 2; t++) roster[t].forEach((p, i) => { p.onCourt = i < 5; p.idx = i < 5 ? p.role : -1; p.chair = -1; p.walkTo = null; }); rebuildLists(); titleScene(); }
$('pbtn').addEventListener('click', togglePause);
// ================= 全螢幕 =================
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const inFrame = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
const isIOS = IOS;
function isFull() { return standalone || !!(document.fullscreenElement || document.webkitFullscreenElement); }
function fsTip() {
  let t;
  if (inFrame) t = '現在遊戲是在 Claude 的預覽視窗裡開的，這個視窗不允許遊戲自己切全螢幕。<br><br>要全螢幕玩：把遊戲網址用手機瀏覽器開，再照下面的方式加到主畫面。';
  else t = '';
  if (isIOS) t += (t ? '<br><br>' : '') + '<b>iPhone</b>：Safari 不支援網頁自己切全螢幕。請按 Safari 下方的 <b>分享</b> → <b>加入主畫面</b>，之後從主畫面的圖示打開，就會是沒有網址列的全螢幕。';
  else t += (t ? '<br><br>' : '') + '<b>Android</b>：在 Chrome 開遊戲網址，按「全螢幕」按鈕即可；也可以在 Chrome 選單選 <b>加到主畫面</b>，從圖示打開就是全螢幕。';
  $('fsText').innerHTML = t; $('fstip').classList.add('show');
}
function goFullscreen(showTip = true) {
  const el = document.documentElement;
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!req || isFull()) { if (showTip && !isFull()) fsTip(); return; }
  try {
    const r = req.call(el, { navigationUI: 'hide' });
    if (r && r.then) r.then(() => { screen.orientation?.lock?.('landscape').catch(() => { }); }).catch(() => { if (showTip) fsTip(); });
  } catch (e) { if (showTip) fsTip(); }
}
$('fsbtn').addEventListener('click', () => goFullscreen(true));
$('fsBtn2').addEventListener('click', () => goFullscreen(true));
$('fsClose').addEventListener('click', () => $('fstip').classList.remove('show'));
const fsSync = () => document.body.classList.toggle('fs', isFull());
document.addEventListener('fullscreenchange', fsSync); document.addEventListener('webkitfullscreenchange', fsSync); fsSync();
function renderTac() {
  const b = (k, v, cur, name) => `<button data-k="${k}" data-v="${v}" class="${cur === v ? 'on' : ''}">${name}</button>`;
  $('tacO').innerHTML = Object.entries(PLAY_NAMES).map(([v, n]) => b('o', v, S.play[myTeam()], n)).join('');
  $('tacD').innerHTML = Object.entries(DEF_NAMES).map(([v, n]) => b('d', v, S.defense[myTeam()], n)).join('');
  $('tbtn').textContent = '戰術：' + PLAY_NAMES[S.play[myTeam()]].replace('進攻', '') + '／' + { man: '人盯人', zone: '區域', press: '緊迫' }[S.defense[myTeam()]];
}
$('tbtn').addEventListener('click', () => { $('tac').classList.toggle('show'); renderTac(); });
$('tac').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (LINK.guest && b.dataset.k) { linkSend({ k: 'tac', o: b.dataset.k, v: b.dataset.v }); $('tac').classList.remove('show'); return; }
  if (b.dataset.k === 'o') S.play[0] = b.dataset.v; else if (b.dataset.k === 'd') S.defense[0] = b.dataset.v; else { $('tac').classList.remove('show'); return; }
  renderTac(); if (b.dataset.k === 'o') msg('進攻：' + PLAY_NAMES[S.play[0]]); else cast([S.defense[0] + '_t'], { team: 0, pri: 4, ttl: 2 });
});
renderTac();
$('resume').addEventListener('click', togglePause);
$('callTO').addEventListener('click', () => { if (!canUserTimeout()) return; S.paused = false; $('pause').classList.remove('show'); callTimeout(0); });
$('lineup').addEventListener('click', () => { $('pause').classList.remove('show'); openSubPanel(); });
$('boxBtn').addEventListener('click', () => { boxTab = 0; renderBox(); $('pause').classList.remove('show'); $('brkTitle').textContent = '比賽數據'; $('brkSub').textContent = `${TEAM_INFO[0].name} ${S.score[0]} : ${S.score[1]} ${TEAM_INFO[1].name}`; $('brkBtn').textContent = '回到比賽'; S.boxFromPause = true; $('brk').classList.add('show'); });
$('restart').addEventListener('click', () => { S.paused = false; $('pause').classList.remove('show'); if (['three', 'dunk', 'practice', 'tutorial'].includes(S.mode)) { exitSolo(); rebuildAfterSolo(); $('title').classList.remove('show'); $('hud').classList.add('show'); startMode(); } else if (!$('lobReset').hidden) startLobBreak(); else newGame(); });
$('quit').addEventListener('click', () => { if (linked()) { linkSend({ k: 'bye' }); const g = LINK.guest; $('pause').classList.remove('show', 'guest'); linkEnd(); if (g) return; } castReset(); S.paused = false; $('pause').classList.remove('show'); $('hud').classList.remove('show'); exitSolo(); S.phase = 'title'; $('title').classList.add('show'); rebuildAfterSolo(); });
$('mute').addEventListener('click', () => { muted = !muted; setMuted(muted); $('mute').textContent = muted ? '音效：關' : '音效：開'; });
document.addEventListener('visibilitychange', () => { audioSleep(document.hidden); if (document.hidden && !S.paused && !['title', 'over', 'break', 'timeout'].includes(S.phase)) togglePause(); });

// ================= 選球隊 =================
// 主畫面點隊名就能換隊。每一隊是一面掛在球館橫樑上的隊旗；選到的會晃兩下。換隊時只下載新球員，舊的從顯示卡記憶體清掉
const CLUBSW = { busy: false, side: 0, want: null };
function dropPlayer(p, keep) {
  const A = p.A; if (!A) return; const b = A.body, c = b.c; scene.remove(b.group); b.mat.dispose(); p.numTex?.dispose(); b.sk.boneTexture.dispose(); if (p.hair) { p.hair.mat.dispose(); for (const g of [p.hair.gH, p.hair.gL, p.hair.gF]) g.dispose(); } p.A = p.hair = p.face = null;
  if (keep) return; for (const k of ['geo0', 'geo1', 'geo2', 'geo3', 'geoFocus']) c[k]?.dispose(); for (const k of ['base', 'nrm', 'msk']) c[k]?.dispose(); if (CH[p.model] === c) delete CH[p.model];
}
// 連線：客人要先把房主選的兩隊載好才開始（不改自己存的球隊）
async function clubsReady(want) { if (!want) return; for (let k = 0; k < 400 && (!READY || !ALLIN || CLUBSW.busy); k++) await new Promise(r => setTimeout(r, 100)); if (S.clubs.join() !== want.join()) await useClubs(want[0], want[1], false); for (let k = 0; k < 400 && !ALLIN; k++) await new Promise(r => setTimeout(r, 100)); }
async function useClubs(a, b, save = true) {   // 把場上兩邊換成這兩隊；先發到齊就能看，板凳在背後載
  if (CLUBSW.busy || S.clubs[0] === a && S.clubs[1] === b) return; CLUBSW.busy = true; ALLIN = false; const el = $('wait'), msg = el.querySelector('span'), old = [...roster[0], ...roster[1]], was = S.clubs.slice(); el.classList.add('show'); msg.textContent = `${CLUBS[was.includes(a) ? b : a].name}隊進場中…`;
  try {
    const keep = new Set([a, b].flatMap(c => ROSTER[c].map(x => x[0]))); for (const p of old) dropPlayer(p, keep.has(p.model)); ctrl = null; ball.holder = null; S.clubs = [a, b]; [a, b].forEach((c, t) => fillRoster(t, c)); rebuildLists(); setCourtPeople();
    if (VO.any || VO.busy) voLoad(...clubVo()); if (S.series) { S.series = null; store.set('series', null); } S.colors = [CLUBS[a].color, CLUBS[b].color]; if (save) { store.set('colors', S.colors); if (!params.has('clubs')) store.set('clubs', S.clubs); }
    const all = [...roster[0], ...roster[1]], join = async p => { if (!CH[p.model]) await getMan(p.model); else if (HAIRDO[p.uid]) await getHair(HAIRDO[p.uid].style); if (TATTOO[p.uid]) await getTat(p.uid); attach(p); if (!p.onCourt) p.chair = -1; }; await Promise.all(all.filter(p => p.onCourt).map(join)); applyTeamColors(); titleScene(); renderColorOpts(); renderClubs(); el.classList.remove('show');
    for (const p of all.filter(p => !p.onCourt)) { await join(p); if (!params.has('fast')) await new Promise(r => setTimeout(r, 20)); } applyTeamColors();
  } catch (e) { console.error(e); location.reload(); } finally { msg.textContent = '球員進場中…'; el.classList.remove('show'); CLUBSW.busy = false; ALLIN = true; }
}
const pickClub = (t, c) => { const o = S.clubs[1 - t]; if (o === c) return useClubs(...(t ? [S.clubs[1], c] : [c, S.clubs[0]])); return useClubs(...(t ? [o, c] : [c, o])); };   // 選到對手那一隊＝兩邊對調
const clubGauge = (c, k) => { const m = ROSTER[c].slice(0, 5).map((r, i) => (ATTR[i][k] || 1) * (ARCH[r[4]].m[k] || 1)); return m.reduce((a, b) => a + b, 0) / 5; };
const GAUGE = [['外線', c => .55 * clubGauge(c, 'three') + .45 * CLUBS[c].style.three], ['速度', c => .5 * clubGauge(c, 'spd') + .5 / CLUBS[c].style.tempo], ['傳導', c => .4 * clubGauge(c, 'handle') + .6 * CLUBS[c].style.move], ['防守', c => .6 * clubGauge(c, 'def') + .4 * CLUBS[c].style.rim], ['籃板', c => .6 * clubGauge(c, 'reb') + .4 * CLUBS[c].style.glass]];
let GMAX = null;
function renderClubs() {
  GMAX ||= GAUGE.map(([, f]) => { const v = CLUBS.map((_, i) => f(i)); return [Math.min(...v), Math.max(...v)]; }); for (let t = 0; t < 2; t++) { const c = CLUBS[S.clubs[t]], b = $('club' + t); b.innerHTML = `<i style="background:${PALETTE[S.colors[t]].ui}"></i>${c.name}`; }
  const t = CLUBSW.side, cur = CLUBSW.want ?? S.clubs[t]; $('clubHd').textContent = t ? '對手是誰？' : '今天帶哪一隊？';
  $('clubRow').innerHTML = CLUBS.map((c, i) => c.soon ? '' : `<button class="flag${i === cur ? ' on' : ''}" data-c="${i}" style="--f:${PALETTE[c.color].ui};--g:${PALETTE[c.color].trim}"><b>${c.name}</b><small>${c.city}</small><em>${c.feat}</em>${S.clubs[1 - t] === i ? `<u>${t ? '我方' : '對手'}</u>` : ''}</button>`).join('');
  const c = CLUBS[cur]; $('clubInfo').innerHTML = `<div class="cg">${GAUGE.map(([n, f], k) => { const v = GMAX[k][1] > GMAX[k][0] ? (f(cur) - GMAX[k][0]) / (GMAX[k][1] - GMAX[k][0]) : .5, d = Math.round(3 + v * 6); return `<p><span>${n}</span>${'<s></s>'.repeat(d)}${'<s class="o"></s>'.repeat(9 - d)}</p>`; }).join('')}</div><div class="cm"><h3>${c.feat}</h3><p>${c.note}</p><ol>${ROSTER[cur].slice(0, 5).map(r => `<li><b>${r[3]}</b>${r[1]}<span>${ARCH[r[4]].name}</span></li>`).join('')}</ol></div>`;
}
function openClubs(t) { if (!READY || LINK.guest) return; CLUBSW.side = t; CLUBSW.want = null; renderClubs(); $('clubp').classList.add('show'); }
for (const t of [0, 1]) $('club' + t).addEventListener('click', () => openClubs(t));
$('clubRow').addEventListener('click', e => { const b = e.target.closest('.flag'); if (!b) return; CLUBSW.want = +b.dataset.c; renderClubs(); });
$('clubGo').addEventListener('click', () => { const w = CLUBSW.want, t = CLUBSW.side; $('clubp').classList.remove('show'); CLUBSW.want = null; if (w != null && w !== S.clubs[t]) whenIn(() => pickClub(t, w)); });
$('clubNo').addEventListener('click', () => { CLUBSW.want = null; $('clubp').classList.remove('show'); });
renderClubs();


// ================= 鏡頭 =================
// 電視轉播視角：場邊高處、長焦鏡頭，跟著球平移並小角度轉動
// Sample the viewport once, before any HUD mutations in the frame.
import {FollowCamera} from './follow-camera.js';
const followView=new FollowCamera();
let viewWidth=innerWidth,viewHeight=innerHeight;
const CAM = { x: 0, z: 0, w: 18, fx: 0, fz: 0, yaw: 0, cut: true, lead: 0, poss: -1, run: 0 }, _cp = V3(), _cl = V3();
function setFov(w, dist, minH) { const asp = viewWidth / Math.max(1, viewHeight), h = Math.max(w / asp, minH), v = clamp(2 * Math.atan(h / 2 / dist) / D2R, 8, 62); if (Math.abs(camera.fov - v) > 0.005 || Math.abs(camera.aspect - asp) > 1e-3) { camera.fov = v; camera.aspect = asp; camera.updateProjectionMatrix(); } }
// 轉播台鏡頭：先拍三個人，之後誰講話就切到誰（近景、兩人、三人輪流用）
const TX = 4.4;   // 標題畫面兩隊各站在場中央左右
const BC = { k: 'all', t: 0, v: null };
function boothCam(dt) {
  if (!S.boothOn) { BC.k = 'all'; BC.t = 0; BC.v = null; } BC.t += dt; const z0 = -(HZ + 2.42), s = crew.find(p => { const q = speaking(p.v); return q && q.dur > 1 && q.key[1] !== 'y' && q.key[1] !== 'b' && CA.t - q.t0 > 0.12; });
  if (s && s.v !== BC.v) { if (BC.t > (BC.k === 'all' ? 4.2 : 2.4)) { const r = Math.random(); BC.k = BC.k !== 'all' && r < 0.4 ? 'all' : r < 0.72 ? s.v : s.v === 'A' ? pick(['C2', 'D2']) : s.v + '2'; BC.t = 0; } BC.v = s.v; } else if (BC.t > 7 && BC.k !== 'all') { BC.k = 'all'; BC.t = 0; }
  const k = BC.k, u = Math.min(1, BC.t / 7), X = v => crew.find(p => p.v === v).home.x, one = k.length === 1, x = k === 'all' ? 0 : one ? X(k) : X(k[0]) / 2, w = k === 'all' ? 3.9 : one ? 2.0 : 2.8, d = k === 'all' ? 4.4 : one ? 2.9 : 3.5;
  camera.position.set(x * (one ? 0.62 : 0.8) + lerp(-0.12, 0.12, u) * (one ? 0.5 : 1.4), one ? 1.36 : 1.5, z0 + d); camLook.set(x, one ? headOf(crew.find(p => p.v === k), _hd).y - 0.17 : 1.12, z0); camera.lookAt(camLook); setFov(w * lerp(1, 0.965, u), d, one ? 0.92 : 1.2); stage.blur(one ? 4.6 : k === 'all' ? 3.0 : 3.8); CAM.x = 0; CAM.yaw = 0; CAM.cut = true;
}
// 得分的那一格已經換球權，鏡頭仍要看原來那一端的籃網。
function jumpGoal() {
  return S.goal?.phase === S.phase && S.goal;
}
const finishLabel = {clean:'空心', graze:'擦框', bounce:'彈框', rattle:'連彈', bank:'擦板', 'bank-rim':'框＋板'};
function rimPoints() {
  const el = $('rimPoints'), goal = jumpGoal(), age = goal?.age;
  el.hidden = !goal || age < .05 || age >= .74 || !!CU.p;
  if (el.hidden) return;
  const v = _cl.set(goal.side * BASKET_X, RIM_H, 0).project(camera);
  const rimX=(v.x+1)*viewWidth/2, gap=Math.max(54,viewHeight*.15);
  const x=rimX+goal.side*gap;
  // The confirmed score card occupies the band just below the clock.
  const safeTop=goal.slot>=0 ? 99 : 68;
  const y=clamp((1-v.y)*viewHeight/2-15*smooth(.05,.6,age),safeTop,viewHeight-36);
  const text='+'+goal.pts, detail=finishLabel[goal.finish]||'';
  if(el.firstElementChild.textContent!==text)el.firstElementChild.textContent=text;
  if(el.lastElementChild.textContent!==detail)el.lastElementChild.textContent=detail;
  const anchor=x<42 || x>viewWidth-42 ? rimX-goal.side*gap : x;
  el.style.transform = `translate(${anchor}px,${y}px) translate(-50%,-50%)`;
  el.style.opacity = smooth(.05,.14,age) * (1 - smooth(.53,.74,age));
}
// Share a fixed two-person shot with the delayed viewer. Send the
// framing in court metres. Each phone still chooses its own FOV.
function deliveryHeight(z){
  const row=Math.max(1.4,KEY_HALF-.09-z);
  return clamp(BALL_R+7.25*(2.39-BALL_R)/row,9.2,11.5);
}
function deliveryView(){
  if(LINK.guest)return LINK.delivery;
  const f=S.ft;
  if(!f || !(f.b?.serve || f.stage==='aim' && f.t<.16 && !f.shooter.action))return null;
  if(f.deliveryView && (!f.b?.serve || f.b.framed))return f.deliveryView;
  const sh=f.shooter,r=ftRef();
  if(!r)return null;
  const x=(r.pos.x+sh.pos.x)*.5,z=(r.pos.z+sh.pos.z)*.5;
  // Keep a clear ray over the near row of raised hands, all the
  // way down to floor contact, even when the lead pivots.
  const width=Math.max(7.58,hyp(sh.pos.x-r.pos.x,sh.pos.z-r.pos.z)+2.1);
  if(f.b?.serve)f.b.framed=true;
  return f.deliveryView={x,z,width};
}
function updateCamera(dt) {
  const goal = jumpGoal(), phNow=S.phase;
  const following=SET.view==='follow' && ['live','tipoff','inbound','ft','dead','practice'].includes(phNow);
  if(!following)followView.active=false;
  // 球從觀眾席前方飛過時，只調整看台貼圖，球、網和球員保留原本的細節。
  const finish = goal || CIN.p || S.phase === 'replay' || ball.state === 'shot' ||
    (ball.state==='pass' && ball.pass?.lob) || ball.holder?.action === 'shoot' || ball.holder?.action === 'dunk' || ball.holder?.action === 'layup';
  CAM.crowdFade = lerp(CAM.crowdFade || 0, finish ? 1 : 0, 1 - Math.exp(-dt * (finish ? 4.6 : 2.8)));
  if (cineCam()) return; if (boothTime()) { boothCam(dt); S.boothOn = true; return; } if (S.boothOn) { S.boothOn = false; stage.blur(0); } if ((!goal || goal.age > (goal.slot>=0 ? 1.16 : .74)) && (CU.p || CU.q.length) && cuCam(dt)) return;
  const ph = S.phase, cut = CAM.cut; CAM.cut = false; const ease = r => cut ? 1 : 1 - Math.exp(-dt * r);
  // Stay on both people through the catch. Cut to the shooting
  // view for the routine, or immediately on an early button press.
  const line=ph==='ft' && deliveryView();
  if(line){
    const {x,z,width}=line;
    camLook.set(x,1.15,z);
    camera.position.set(x,deliveryHeight(z),z+7.25);
    camera.lookAt(camLook);
    setFov(width,camera.position.distanceTo(camLook),3.62);
    CAM.x=x;CAM.z=z;CAM.cut=true;
    return;
  }
  if(following){
    followView.update(camera,camLook,dt,cut,viewWidth,viewHeight,S,ball,goal,players,ctrl,LINK.guest ? LINK.lens : null);
    CAM.x=camLook.x; CAM.z=camLook.z; CAM.yaw=-Math.atan2(followView.rightZ,followView.rightX);
    return;
  }
  if (ph === 'title') { // 標題：先看自己的五個人，過幾秒平移到對手
    if(showcase){
      const v=showcase,H=v.player.A.body.c.H,r=v.close?3.6:5.0;
      const h=(v.close?.95:1.42)*H, y=H*(v.close?.817:.568);
      v.angle=lerp(v.angle,+$('poseOrbit').value*D2R,1-Math.exp(-12*dt));
      const sn=Math.sin(v.angle),cs=Math.cos(v.angle);
      const dx=Math.min(viewWidth/viewHeight,2.65)*h*.18;
      const x=v.player.pos.x-dx*cs,z=v.player.pos.z+dx*sn;
      camera.position.set(x+sn*r,y+.03,z+cs*r);camera.lookAt(x,y,z);
      setFov(2.44,r,h);return;
    }
    CAM.t=(CAM.t||0)+dt;
    const H=4.8,P=1.34,T=CAM.t%(2*(H+P));
    const k=smooth(H,H+P,T)-smooth(2*H+P,2*(H+P),T);
    const w=8.66,asp=viewWidth/viewHeight;
    const a=Math.sin(CAM.t*.52)*.065,r=6.42+Math.sin(CAM.t*.74)*.16;
    const shift=asp<1?0:Math.min(.247, .102+154/viewWidth);
    const sh=lerp(-TX,TX,k)-Math.max(w,asp*2.95)*shift;
    camera.position.set(sh+Math.sin(a)*r,1.22+Math.sin(CAM.t*.42)*.09,2+Math.cos(a)*r);
    camera.lookAt(sh,asp<1?-1.12:1.09,2);setFov(w,r,2.95);return;
  }
  if (ph === 'intro') { const t = S.introT; if (t < IN.t0) { const u = t / IN.t0, a = lerp(-1.1, 0.1, u * u * (3 - 2 * u)), r = lerp(24, 10.4, u); camera.position.set(Math.sin(a) * r, lerp(11, 1.9, smooth(0.12, 1, u)), Math.cos(a) * r); camera.lookAt(0, lerp(2.5, 1.25, u), 0.8); setFov(lerp(26, 11.8, u), r, 3.4); } else { // 先發介紹：近距離橫移，每個人停一下
      const u = clamp((t - IN.t0) / IN.per, 0, 9.999), i = Math.floor(u), f = u - i, a = introWho(i), b = introWho(Math.min(9, i + 1)), x = lerp(a.pos.x, b.pos.x, smooth(0.70, 1.12, f)) - (i > 0 && f < 0.12 ? (a.pos.x - introWho(i - 1).pos.x) * (1 - smooth(0.70, 1.12, f + 1)) : 0) + lerp(-0.07, 0.07, f), z = 1.6, h = lerp(a.hcm, b.hcm, smooth(0.7, 1.1, f)) / 190; camera.position.set(x + 0.30, 1.42 * h, z + 3.1); camera.lookAt(x + 0.12, 1.33 * h, z); setFov(2.2, 3.1, 1.66 * h); } CAM.yaw = 0; return; }
  if ((ph === 'contest3' || (S.contestOver && S.mode === 'three')) && ctrl) {
    // 保留射手後方視角。球越過頭頂後再帶向籃框，下一球回到原本的球架。
    const flight = ball.state === 'shot' && ball.shot?.kind === 'jump';
    const rackFocus = flight ? .82 : goal ? .52 : 0;
    const aw = V3(ctrl.pos.x - BASKET_X, 0, ctrl.pos.z).normalize(), rt = V3(aw.z, 0, -aw.x); _cp.set(ctrl.pos.x + aw.x * 4.6 + rt.x * 1.5, 2.5, ctrl.pos.z + aw.z * 4.6 + rt.z * 1.5); camera.position.lerp(_cp, ease(3)); camLook.lerp(_cl.set(lerp(ctrl.pos.x,BASKET_X,.55+.36*rackFocus), 2 + 1.36*rackFocus, ctrl.pos.z * (.45-.36*rackFocus)), ease(4)); camera.lookAt(camLook); setFov(9, 9, 4.6); CAM.yaw = Math.atan2(camera.position.x - camLook.x, camera.position.z - camLook.z); return; }
  if (ph === 'timeout') { // 暫停：大螢幕 → 板凳前圍圈聽教練講戰術 → 中場啦啦隊（08b_timeout.js），一直看到按「回到比賽」
    const T = S.showT, seg = T > 2.6 ? 0 : T > 0 ? 1 : 2, X = S.toTeam ? 6.4 : -6.4, sd = S.toTeam ? -1 : 1, u = seg === 0 ? TOS.lead - T : (2.6 - T) / 2.6; CAM.yaw = 0; CAM.cut = true;
    if (seg === 2) { danceCam(extras.camT); return; } danceCam.k = -1;
    if (seg === 0) { camera.position.set(0, 9.2, lerp(19.6, 18.2, u)); camLook.set(0, 11.7, 2); CAM.tw = 12.6; } else { camera.position.set(X + sd * lerp(2.3, 0.7, u), lerp(1.75, 2.0, u), lerp(-2.7, -3.5, u)); camLook.set(X + sd * lerp(0.3, 0, u), 1.18, -(HZ + 0.7)); CAM.tw = lerp(5.6, 4.6, u); }
    camera.lookAt(camLook); setFov(CAM.tw, camera.position.distanceTo(camLook), seg === 1 ? 2.6 : 6.2); return; }
  if (ph === 'replay' && S.replay) { const R = S.replay, s = R.side, b = ball.pos, w = R.who && R.who.A ? R.who.A.body.sk.data : null, near = R.kind !== 'jump'; if (R.cp) _cp.set(R.cp[0], R.cp[1], R.cp[2]); if (near && R.base) { if (!R.cp) _cp.set(s * (HX + 1.5), 1.5, 4.4); _cl.set(lerp(b.x, s * BASKET_X, 0.35), clamp(b.y * 0.7 + 0.3, 1.2, 2.6), b.z * 0.6); setFov(6.2, 6, 3.4); } else if (near) { if (!R.cp) _cp.set(s * (BASKET_X - 5.4), 1.3, 7.2); _cl.set(lerp(b.x, s * BASKET_X, 0.45), clamp(b.y * 0.62 + 0.4, 1.2, 2.5), b.z * 0.5); setFov(6.8, 8, 3.7); } else { if (!R.cp) _cp.set(s * 3.0, 2.1, 9.6); _cl.set(lerp(b.x, s * BASKET_X, 0.3), clamp(b.y * 0.6 + 0.3, 1.3, 3.0), b.z * 0.7); setFov(9.5, 11, 4.8); } const first = R.t < 0.02 || cut; camera.position.copy(_cp); if (first) camLook.copy(_cl); else camLook.lerp(_cl, 1 - Math.exp(-dt * 7)); camera.lookAt(camLook); return; }
  const h = ball.holder, bx = h ? h.pos.x : ball.pos.x, bz = h ? h.pos.z : ball.pos.z, live = ['live', 'dead', 'inbound'].includes(ph); let tx = bx, tz = bz * 0.35, w = 15.8;
  // Direction and pace belong to the current possession. A steal at
  // half court must not inherit the old ball handler's running lead.
  if(cut || ph!=='live' || S.poss!==CAM.poss){
    CAM.poss=S.poss;
    CAM.lead=CAM.run=0;
  }
  if (ph === 'ft' && S.ft) { tx = basketX(S.ft.team) * 0.74; tz = 0.2; w = 12.5; } else if (ph === 'tipoff') { tx = 0; tz = 0; w = 10.2; } else if (ph === 'contestD') { tx = lerp(bx, BASKET_X, 0.5); tz = 0; w = 12.5; } else if (ph === 'practice') { tx = lerp(bx, basketX(0), 0.45); w = 14.5; }
  else if (live) {
    const at = S.poss >= 0 ? S.attack[S.poss] : 0, shot = ball.state === 'shot' || (ball.state === 'loose' && ball.missed);
    if (shot && ball.shot) { const b = basketX(ball.shot.team); tx = lerp(bx, b * 0.74, 0.62); w = 13.4; } else if (S.fc && at && bx * at > 0) { /* 球權剛換邊、球還在這一頭時跟著球，不先甩到對面再拉回來 */ tx = lerp(bx, at * 7.9, 0.62); w = h && distB(h) < 5.4 ? 13.0 : 15.0; } else if (at) { CAM.lead = lerp(CAM.lead, clamp((h ? h.vel.x : 0) * 0.75, -4, 4), ease(1.6)); tx = bx + at * 1.6 + CAM.lead; w = 17.0; } else tx = bx;
  }
  if (live || ph === 'practice') w += clamp(((ball.shot && ball.state === 'shot' ? ball.shot.shooter.pos.z : bz) - 4.2) * 0.5, 0, 1.5); // 近側底角拉遠一點，腳不會被切掉
  // 起手時留住射手和籃框。出手後依剩餘距離推近，底角球也要算縱深。
  const inPlay = ph === 'live' || ph === 'practice';
  const gather = inPlay && h?.action === 'shoot' && h.shotKind === 'jump';
  const fly = ball.state === 'shot' && !ball.missed && ball.shot;
  const jump = inPlay && !h && ball.shot?.kind === 'jump' && (fly || ball.missed) && (ph !== 'practice' || !S.pr.ret);
  // 勾射用的是 shoot 動作。從起手就跟進禁區，避免進球換邊時才突然追框。
  const paintGather = inPlay && h && (h.action==='layup' || (h.action==='shoot' && h.shotKind==='hook'));
  const paintArc = inPlay && fly && !h && (fly.kind==='layup' || fly.kind==='hook');
  const attack = paintGather || (inPlay && h && (h.action==='dunk' || h.appr));
  const closeFlight = paintArc || (inPlay && fly && !h && (fly.kind==='dunk' || fly.kind==='tip'));
  const hang = !h && !goal && live && players.find(p=>p.action==='hang');
  const inside = attack || closeFlight || hang;
  // A missed layup and a blocked jump shot share the live loose-ball
  // camera. Do not keep aiming at the iron after a perimeter deflection.
  const board=ph==='live' && !h && !goal && !hang && ball.missed && ball.shot &&
    (ball.state==='shot' || ball.state==='loose');
  const focus = goal || gather || jump || inside || board;
  // 長傳先帶到接球人，讓最後一段球路、接球和第一步留在同一鏡。
  // 只使用已出手的傳球；短傳、手遞手、失誤和出手不沿用預測落點。
  const pass=!focus && !h && (ph==='live'||ph==='inbound') && ball.state==='pass' ? ball.pass : null;
  if(CAM.pass!==pass){
    CAM.pass=pass;
    // 出球後傳球者可能立刻反跑，只在第一次看到傳球時量距離。
    if(pass?.tgt){
      const start=pass.from?.pos || ball.pos;
      // Use the released ball, not the receiver's catch pose. A high lob
      // can cross behind the clock before a camera tracking only Y can tilt.
      if(pass.lob)CAM.lobPeak=ball.pos.y+Math.max(0,ball.vel.y)**2/19.6;
      CAM.passLength=hyp(pass.tgt.x-start.x,pass.tgt.z-start.z);
    }
  }
  let pan=0,lobRise=0;
  if(pass?.tgt && !pass.hand){
    const b=pass.tgt,span=CAM.passLength;
    pan=(pass.lob?1:smooth(4.5,8,span))*smooth(0,.14,pass.t)*(1-smooth(0,.18,pass.t-pass.T));
    if(pan){
      const lead=.28/Math.max(.28,pass.T-pass.t);
      // 半場回傳外線不能把籃框帶出畫面。空接則要先看到接球點。
      const at=S.attack[S.poss];
      const end=S.fc && !pass.lob && b.x*at>0 ? lerp(b.x,at*8.4,.52) : b.x;
      tx=lerp(tx,lerp(bx,end,lead),pan);
      tz=lerp(tz,lerp(bz,b.z,lead)*.61,pan);
      const wide=15.4+2.2*smooth(10,19,span)+clamp(b.z-3.6,0,3)*1.12;
      w=lerp(w,pass.lob?14:wide,pan);
      if(pass.lob){
        // The far wing projects higher. Release the extra tilt before
        // the catch so the dunker's feet and rim stay together in frame.
        const depth=smooth(5,-6,bz);
        lobRise=pan*(1-smooth(.56,.86,pass.t/pass.T))*clamp(.54*(CAM.lobPeak-3.7)+.66*depth,0,1.8);
        w+=lobRise*1.85;
      }
    }
  }
  const soloHandle = ph==='practice' && h && !S.tut && !focus && !h.post &&
    (h.mv?.A.stationary || (h.drib && inp.mag<.3 && speedOf(h)<1.25));
  const up = fly ? ball.pos.y + Math.max(0, ball.vel.y) ** 2 / (2 * 9.81) : ball.pos.y;
  // Keep the catch and the first grounded step in one shot. Blend out
  // sooner on a defensive board so the outlet can take over immediately.
  let settle=0;
  if(board){
    CAM.boardTeam=ball.shot.team; CAM.caught=null; CAM.held=0;
  }else if(CAM.boardTeam!=null){
    if(!cut && !focus && ph==='live' && h && (!CAM.caught || CAM.caught===h)){
      CAM.caught=h;
      CAM.held+=dt;
      settle=1-smooth(.055,h.team===CAM.boardTeam ? .45 : .29,CAM.held);
    }
    if(!settle)CAM.boardTeam=CAM.caught=null;
  }
  if (inside && !goal) {
    const basket = basketX(attack ? h.team : closeFlight ? fly.team : hang.team);
    const d = hyp(bx-basket,bz);
    const lead = attack ? .4 : .68;
    tx = lerp(bx,basket,lead);
    tz = bz*(1-lead);
    w = (ph==='practice'?9.65:10.45) + .84*Math.max(0,d-2.3) + .46*Math.max(0,bz-1.4);
    CAM.lead = 0;
  } else if (soloHandle) {
    tx = bx; tz = bz; w = 5.95;
  } else if (focus && !board) {
    const basket = goal ? goal.side * BASKET_X : basketX(gather ? h.team : ball.shot.team);
    const distance = goal ? 0 : hyp(bx - basket, bz);
    const near = 1 - smooth(.55, 6.5, distance);
    // 彈框後跟籃板球走。進球則留住框和網，直到要發球或播重播。
    const rebound = jump && ball.missed;
    const lead = rebound ? .26 : gather ? .49 : .54 + near * .28;
    tx = goal ? basket : lerp(bx, basket, lead);
    tz = goal ? 0 : bz * (1 - lead);
    w = 10.1 + 4.8 * (1 - near) + Math.max(0, distance - 8) * 1.35;
    if (rebound) w = Math.max(w, 12.6);
    // Hold the net first, then widen towards the actual scorer. The dead
    // ball can roll under the stand and must not pull this shot with it.
    if(goal && goal.slot>=0 && goal.age>.18){
      const p=teams[goal.team][goal.slot];
      if(p?.onCourt && !p.hidden){
        const u=smooth(.18,.80,goal.age);
        const dx=clamp(p.pos.x-basket,-10,10),z=p.pos.z;
        tx+=.44*dx*u;
        tz=clamp(.55*z,-2.3,3.6)*u;
        const nearSide=Math.max(0,z);
        w=lerp(w,Math.max(11.4+1.28*nearSide,2.3+1.58*Math.abs(dx)+.45*nearSide),u);
      }
    }
    if (gather && h.act?.fadeAway) w -= .85;
    CAM.lead = 0;
  } else {
    const lim = Math.max(2, HX - w * (.40-.114*pan));
    tx = clamp(tx, -lim, lim);
  }
  // 底角起跳到落地先保留鞋底，球升高再逐漸交給追球鏡頭。
  const plant = gather || paintGather ? 1 :
    (jump && fly) || paintArc ? 1-smooth(.16,.51,fly.t ?? 1) : 0;
  let corner=0;
  if(plant){
    const z=h ? bz : fly.shooter.pos.z;
    corner=plant*smooth(3,7,z);
    w+=plant*Math.max(0,11.3+Math.max(0,z)*1.15-w);
  }
  const dribble=ph==='live' && h && !focus && S.poss===h.team;
  const scramble=ph==='live' && !h && !focus && ball.state==='loose' && !ball.missed;
  let sideline=0, attackingLift=0;
  if(dribble){
    const dir=S.attack[h.team],progress=bx*dir;
    const pace=smooth(2.2,6.4,h.vel.x*dir);
    if(pace || CAM.run)CAM.run=lerp(CAM.run,pace,ease(8));
    if(CAM.run<.001)CAM.run=0;
    // Lead a sprint across midcourt, then meet the finisher near the lane.
    // Leave foot room as the runner comes down the near sideline.
    const run=CAM.run, lane=clamp(progress+4.55,-8.4,10.15);
    sideline=smooth(3,7,bz);
    attackingLift=.46*smooth(4,9,progress)*smooth(-3,1,bz)*(1-sideline);
    // Hold the corner as the wing decelerates near the baseline.
    tx=lerp(lerp(tx,dir*10.15,smooth(7.2,11.5,progress)),dir*lane,run);
    tz+=1.1*sideline;
    w=lerp(w,17.5-2.9*smooth(4,11,progress)+sideline*1.8,run);
    // Keep the glass in frame as the handler sets up in the near corner.
    w=Math.max(w,11.3+Math.max(0,bz)*1.15*smooth(6.5,10,progress));
  }else if(scramble){
    // A poke can be recovered by either side. Hold the contest while the
    // loose ball is between them, without the former offence's lead.
    CAM.run=CAM.lead=0;
    tx=clamp(bx+.12*ball.vel.x,-10.5,10.5);
    sideline=smooth(3,7,bz);
    tz+=sideline;
  }else if(CAM.run>.12 && pass?.tgt && !pass.lob && !pass.hand && S.poss>=0 &&
           (pass.tgt.x-bx)*S.attack[S.poss]>0){
    // Forward pass after a sprint. The passer is already behind the camera
    // centre, so wait for the ball instead of panning back to the passer.
    const dir=S.attack[S.poss];
    tx=dir*Math.max(tx*dir,Math.min(CAM.x*dir,pass.tgt.x*dir));
  }else CAM.run=0;
  if(board || settle){
    const basket=basketX(CAM.boardTeam),wide=smooth(.7,5,hyp(bx-basket,bz));
    const iron=.33*(1-wide),mix=board ? 1 : settle;
    // Allow a small lead in flight, meeting the ball at the first
    // bounce. A blocked shot can reverse direction in a single frame.
    const lead=board ? clamp((ball.pos.y-.12)/Math.max(1,-ball.vel.y),0,.14) : 0;
    const x=bx+clamp(ball.vel.x*lead,-.85,.85),z=bz+clamp(ball.vel.z*lead,-.85,.85);
    tx=lerp(tx,lerp(x,basket,iron),mix);
    if(board){
      if(!cut)tx=CAM.x+clamp(tx-CAM.x,-2.65,2.65);
      CAM.lead=0;
    }
    tz=lerp(tz,z*(.72-.21*iron),mix);
    // At the near sideline the catcher is closer to the lens. Leave
    // foot room as the ball comes down and the rebounder plants.
    w=lerp(w,11.25+4.55*wide+clamp((bz-1.2)*.9,0,4.2),mix);
  }
  // Give high, late arcs room below the clock on wide phone screens.
  // This uses current velocity only. Makes and misses get the same framing.
  const margin=jump && fly && S.quarter>=4 && S.clock<=24 && Math.abs(S.score[0]-S.score[1])<=3
    ? smooth(3.9,5.1,up)*smooth(0,.20,fly.t)*(1+.55*smooth(-2,-6,bz)) : 0;
  w+=.91*margin;
  const follow = focus && !gather && !attack;
  const rate=follow ? 5.4 : w < 11 ? 4 : 2.5+1.9*pan+1.3*CAM.run*(1-pan);
  const move=(tx-CAM.x)*ease(rate);
  CAM.x+=(dribble || scramble) && !cut ? clamp(move,-12*dt,12*dt) : move;
  const nearLimit=goal && goal.slot>=0 ? 3.6 : 2.2+1.1*corner+1.4*sideline+.95*pan+2.6*(board ? 1 : settle);
  CAM.z = lerp(CAM.z, soloHandle ? tz : clamp(tz, -2.4, nearLimit), ease(soloHandle ? 4.5 : follow ? 4 : 2+2.5*pan+1.5*CAM.run*(1-pan)));
  CAM.w = lerp(CAM.w, w, ease(follow ? 3.9 : plant ? 3.1 : w < 11 ? 3.4 : 1.5+1.6*pan));
  // 拋物線頂點先留上緣空間，落下時讓視線回到籃網。高度和縮放分開緩動。
  // A dunk already travels down on its first frame. Never reuse the
  // previous jumper's apex and zoom out again after the catch.
  if (fly && (fly!==CAM.arcShot || ball.vel.y>0)) CAM.apex=up;
  CAM.arcShot=fly;
  const height = fly || (!board && ball.missed && ball.pos.y > 3.6) ? clamp((CAM.apex || 0) - 3.7, 0, 3.2) : 0;
  CAM.up = lerp(CAM.up || 0, height, ease(fly ? 3.6 : 1.8));
  // Keep the toss below the scoreboard even on ultra-wide phones.
  // Tilt as the referee lifts the ball. The two jumpers' feet stay in
  // frame, and the extra height fades into the first possession.
  const toss=ph==='tipoff';
  const lift = toss ? (S.tip?.tossed ? .63 : .16) :
    goal ? (goal.slot>=0 ? .66 : .48) : board ? -.4+.85*smooth(.3,2,ball.pos.y) :
    gather || paintGather || paintArc ? .43 : inside ? .09 : soloHandle ? -.8 :
    jump ? lerp(.68 + clamp((up-3.65)*.38, 0, 1.1),.43,plant)+.38*margin :
    pan ? pan*clamp((ball.pos.y-2)*.58,0,1.3)+lobRise : attackingLift;
  CAM.lift = lerp(CAM.lift || 0, lift, ease(follow ? 6 : 3.8));
  const zoomY = smooth(16, 10, CAM.w);
  CAM.tossRoom=toss ? 1 : cut ? 0 : Math.max(0,(CAM.tossRoom||0)-2.5*dt);
  const minH=6.9*(CAM.w+CAM.up*1.3)/17;
  const frameH=minH+Math.max(0,5.36-minH)*CAM.tossRoom;
  _cp.set(CAM.x * .74, 7.9 - zoomY * 2.2, 19.8 - zoomY * 1.4);
  // 練習原地控球時從斜前方看兩腳。方向依進攻籃框固定，避免隨換手左右搖擺。
  CAM.handle = ph === 'practice' ? lerp(CAM.handle || 0, soloHandle ? 1 : 0, ease(soloHandle ? 3.4 : 6)) : 0;
  if (CAM.handle > .001) {
    const u = CAM.handle;
    _cp.x = lerp(_cp.x, CAM.x + S.attack[0]*8.5, u);
    _cp.y = lerp(_cp.y, 3.8, u);
    _cp.z = lerp(_cp.z, CAM.z + 11.2, u);
  }
  _cl.set(CAM.x, 0.95 + CAM.lift + zoomY * 0.85 + CAM.up * clamp(0.44 - ball.pos.z * 0.035, 0.18, 0.7), CAM.z - 0.15 + zoomY * 0.1); camera.position.copy(_cp); camLook.copy(_cl); if (S.shake > 0) { camera.position.x += rand(-1, 1) * S.shake * 0.05; camera.position.y += rand(-1, 1) * S.shake * 0.05; } camera.lookAt(_cl); setFov(CAM.w + CAM.up * 0.9, _cp.distanceTo(_cl), frameH); CAM.yaw = Math.atan2(_cp.x - _cl.x, _cp.z - _cl.z);
}
const camLook = V3(0, 1, 0);

// ================= 籃球、籃網、標記 =================
import {ballMaterial} from './ball-material.js';
const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 40, 28), ballMaterial()); ballMesh.castShadow = true; ballMesh.receiveShadow = true; ballMesh.layers.enable(1); scene.add(ballMesh); const _q = new THREE.Quaternion(), _ax = V3();
function spinBall(dt) {
  const b=ball;
  if(b.state==='held'){
    const h=b.holder,A=h.A.bl;
    if(A.m==='drib'){
      const x=A.rollX||0,z=A.rollZ||0,speed=hyp(x,z);
      if(speed>.001){
        _q.setFromAxisAngle(_ax.set(x/speed,0,z/speed),dt*speed);
        ballMesh.quaternion.premultiply(_q);
      }
    }else if(h._by!=null){
      _q.setFromAxisAngle(_ax.set(0,1,0),wrap(h.facing-h._by));
      ballMesh.quaternion.premultiply(_q);
    }
    h._by=h.facing;
    return;
  }
  if(!b.holder && ctrl)ctrl._by=null;
  const v = hyp(b.vel.x, b.vel.z); if (b.state === 'shot' && !b.missed) { if (v > 0.1) { _q.setFromAxisAngle(_ax.set(-b.vel.z / v, 0, b.vel.x / v), dt * 13); ballMesh.quaternion.premultiply(_q); } } else if (v > 0.05) { _q.setFromAxisAngle(_ax.set(b.vel.z / v, 0, -b.vel.x / v), dt * Math.min(v / BALL_R, 22) * (b.pos.y < 0.2 ? 1 : 0.35)); ballMesh.quaternion.premultiply(_q); }
}
// ================= 球有彈性：落地壓扁、用力拍出去時沿著飛的方向拉長 =================
// 使用者指定的效果（2026-12-25）：球落地要看得出被壓扁；crossover 壓得像子彈；運球起跑的第一拍、灌籃前的最後一拍要壓得很扁；壓得越扁，反彈越快越有力。
// 「看得出來」是以手機上的比賽鏡頭為準（球只有四十個像素左右），所以量不能小。test/ballsquash.py 會檢查，調小就不會過；要改請先問使用者。
// 做法：往下的速度越快、這一拍越用力，壓得越扁（旁邊鼓出來，體積不變），而且貼在地上的時間越長（0.03～0.07 秒，60 Hz 的手機也有兩到四格）；
// 放開之後在 0.05 秒內追回真正的球路，看起來就是「啪」一下射出去，沿著前進方向拉長，像子彈。只改畫面，球的判定和拍子完全不變。
// d＝畫面上的形變：對稱矩陣的六個數（xx yy zz xy xz yz）＋畫出來的位置跟真正位置差多少（y、x、z）
const BSH = { k: 0, kv: 0, pw: 0, pt: 9, a: 0, ct: 9, hold: 0, cx: 0, cz: 0, d: new Float32Array([1, 1, 1, 0, 0, 0, 0, 0, 0]), t: new Float32Array(9), last: new Float32Array(3) }, _bm = new THREE.Matrix4();
const squashOf = (v, pw) => clamp(0.03 * v + 0.22 * pw, 0, 0.5);   // 往下的速度（公尺／秒）與這一拍的力道 → 壓扁幾成
const SNAP = 0.05;   // 放開之後幾秒追回真正的球路
function ballSquash(v, pw = 0, x = ball.pos.x, z = ball.pos.z) { const a = squashOf(v, pw); if (a > BSH.k) Object.assign(BSH, { k: a, kv: 0, a, ct: 0, hold: 0.02 + 0.1 * a, cx: x, cz: z, hit: true }); }
function ballShape(dt) {
  const b = ball, T = BSH.t, held = b.state === 'held' && b.holder && b.holder.A, bl = held ? b.holder.A.bl : null, drib = bl && bl.m === 'drib' && bl.fly, R = BALL_R;
  // 收球：不把上一拍的壓縮帶到手上
  if (held && !drib) { BSH.hit = false; BSH.k = BSH.kv = 0; BSH.ct = 9; }
  // 剛落地的這一格畫最扁的樣子；貼地的那段時間維持壓扁，之後彈簧彈回（週期約 0.17 秒，回彈過頭兩成多，往上拉長一點再變圓）
  if (BSH.hit) BSH.hit = false; else BSH.ct += dt;
  if (hyp(BSH.cx - ball.pos.x, BSH.cz - ball.pos.z) > 0.9) BSH.ct = 9;   // 球已經不在那附近（換人拿、畫面跳過）：不再貼著上一個落點
  const gone = BSH.ct - BSH.hold;
  if (gone > 0) { const w = 38, z = 0.4, e = Math.min(dt, gone), n = Math.max(1, Math.ceil(e / 0.004)), h = e / n; for (let i = 0; i < n; i++) { BSH.kv += (-w * w * BSH.k - 2 * z * w * BSH.kv) * h; BSH.k += BSH.kv * h; } if (Math.abs(BSH.k) < 0.002 && Math.abs(BSH.kv) < 0.05) BSH.k = BSH.kv = 0; }
  BSH.pt += dt; if (!drib && !(bl && bl.m === 'drib')) BSH.pw = 0;
  const vx = bl ? bl.vx || 0 : b.vel.x, vy = bl ? bl.vy || 0 : b.vel.y, vz = bl ? bl.vz || 0 : b.vel.z, sp = Math.hypot(vx, vy, vz), y = b.pos.y, free = !held && (b.state === 'loose' || b.state === 'pass' || b.state === 'shot' || b.state === 'dead');
  // 快落地的最後零點零二秒先扁一點
  let pre = 0; if ((drib || free) && vy < -2.5 && y > R) { const t = (y - R) / -vy; if (t < 0.024) pre = squashOf(-vy, drib ? BSH.pw : 0) * smooth(0.024, 0.003, t); }
  // 還貼在地上多少：貼地時 1，放開後 SNAP 秒內回到 0（先慢後快：球先在原地彈回圓形，再射出去）；快回到手上時一定已經是 0，球不會離開手
  // A bounce pass carries forward momentum through the impact. The
  // dribble hold would park the mesh at the contact point even as
  // the ball continued past a defender, then rush to the receiver.
  const passing = b.state==='pass' || S.phase==='ft' && S.ft?.b?.to;
  const stick = !passing && (drib || free) ? (gone > 0 ? 1 - Math.min(1, gone / SNAP) ** 2.5 : 1) * (bl && bl.up ? smooth(0.012, 0.045, bl.T ?? 1) : 1) : 0;
  // 一離開地面就很快變回圓的、再拉長（用力的那種 0.03 秒內），不會扁扁地飛上來
  const sq = Math.max(BSH.k * (BSH.pw > 0.3 ? 1 - smooth(0, 0.03, gone) : 1), pre); let s = 1, nx = 0, ny = 1, nz = 0;
  // 放開後的拉長：沿著飛的方向，力道越大越長
  const st = drib && sp > 1 ? (clamp((sp - 6) * 0.03, 0, 0.12) + 0.42 * BSH.pw) * smooth(0, 0.04, BSH.pt) * (bl.up ? smooth(0.015, 0.07, bl.T ?? 1) * smooth(0, 0.02, gone) : 1) : 0;
  if (sq > 0.012 && (gone < 0.004 || pre > 0 || sq > st * 0.6)) s = 1 - sq;
  else if (st > 0.01) { s = 1 + st; nx = vx / sp; ny = vy / sp; nz = vz / sp; }
  else if (BSH.k < -0.012) s = 1 - BSH.k;
  const q = 1 / Math.sqrt(s), e = s - q; T[0] = q + e * nx * nx; T[1] = q + e * ny * ny; T[2] = q + e * nz * nz; T[3] = e * nx * ny; T[4] = e * nx * nz; T[5] = e * ny * nz;
  const D = BSH.d, f = T[1] < D[1] && sq > 0.012 ? 1 : 1 - Math.exp(-dt / 0.008); for (let i = 0; i < 6; i++) D[i] += (T[i] - D[i]) * f;   // 壓下去是立刻的，其他變化稍微平滑（換方向時不會跳一下）
  const low = R * D[1];
  // Compress the leather against the floor. Only compensate for the
  // change in radius, never subtract the flight since the last tick.
  D[6] = passing ? Math.min(0,low-R)*smooth(.075,0,y-R) : stick > 0 ? (low - y) * stick : pre > 0 ? Math.min(0, low - y) * smooth(0.12, 0.01, y - R) : 0; D[7] = (BSH.cx - b.pos.x) * stick; D[8] = (BSH.cz - b.pos.z) * stick;   // 壓扁時球底貼著地板
  // 球底離開地板多少，形狀就一定跟著彈回多少：不會有扁扁的球飛在半空中（球心高度 ÷ 球半徑＝最扁只能到這樣）
  { const need = clamp((y + D[6]) / R, 0, 1); if (D[1] < need - 0.01) { const m = Math.min(1, need + 0.02), h = 1 / Math.sqrt(m); D[0] = D[2] = h; D[1] = m; D[3] = D[4] = D[5] = 0; } }
  // 放開後追回球路的那一兩格飛得最快：照畫面上真正移動的方向拉長，看起來就是一顆子彈射出去（離地板太近時不拉長，免得插進地板）
  const L = BSH.last, px = b.pos.x + D[7], py = y + D[6], pz = b.pos.z + D[8];
  if (drib && bl.up && gone > 0 && gone < SNAP + dt && dt > 0) {
    const ux = px - L[0], uy = py - L[1], uz = pz - L[2], u = Math.hypot(ux, uy, uz), k = Math.min(clamp((u / dt - 6) * 0.025, 0, 0.12 + 0.5 * BSH.a), Math.max(0, py / R - 1) * 2);
    if (u < 1.2 && k > 0.03) { const s1 = 1 + k, q1 = 1 / Math.sqrt(s1), e1 = s1 - q1, ax = ux / u, ay = uy / u, az = uz / u; D[0] = q1 + e1 * ax * ax; D[1] = q1 + e1 * ay * ay; D[2] = q1 + e1 * az * az; D[3] = e1 * ax * ay; D[4] = e1 * ax * az; D[5] = e1 * ay * az; }
  }
  L[0] = px; L[1] = py; L[2] = pz;
  // 斜向拉長時，最下緣由形變矩陣垂直列的長度決定。最後才校正畫面上的球心，
  // 保留壓扁、拉長、上一格的球路記錄和手掌接球時機。
  if (y >= 0 && py < 2 * R)
    D[6] = Math.max(D[6], R * Math.hypot(D[3], D[1], D[5]) + .000001 - y);
  if (drib && (stick > 0 || s < 0.98)) clearShoes(b.holder.A, D);
}
// 壓扁的球比較寬、又在地上多貼一下，會碰到運球的人自己的鞋子：把畫出來的球往旁邊讓開（只讓比平常多出來的那一段）
function clearShoes(A, D) {
  const P = A.body.P, b = ball.pos, rv = BALL_R * D[1], rh = BALL_R * Math.max(D[0], D[2]);
  for (let k = 0; k < 2; k++) for (const f of [BN.LFoot, BN.RFoot]) {
    const a = f * 3, c = a + 3, x = b.x + D[7], y = b.y + D[6], z = b.z + D[8], dx = P[c] - P[a], dz = P[c + 2] - P[a + 2], l = dx * dx + dz * dz || 1, t = clamp(((x - P[a]) * dx + (z - P[a + 2]) * dz) / l, -0.35, 1.5), h = y - Math.min(P[a + 1], P[c + 1] + 0.03) + 0.03, r = rv + 0.055; if (Math.abs(h) > r) continue;
    const ex = x - P[a] - dx * t, ez = z - P[a + 2] - dz * t, d = Math.hypot(ex, ez) || 1e-4, need = rh * Math.sqrt(1 - h * h / (r * r)) + 0.05 - d; if (need > 0) { D[7] += ex / d * need; D[8] += ez / d * need; }
  }
}
// 把形變套到球上：位置 × 形變 × 自轉
function ballMatrix() {
  const D = BSH.d, m = _bm.makeRotationFromQuaternion(ballMesh.quaternion).elements, o = ballMesh.matrix.elements, p = ball.pos;
  for (let c = 0; c < 3; c++) { const x = m[c * 4], y = m[c * 4 + 1], z = m[c * 4 + 2]; o[c * 4] = D[0] * x + D[3] * y + D[4] * z; o[c * 4 + 1] = D[3] * x + D[1] * y + D[5] * z; o[c * 4 + 2] = D[4] * x + D[5] * y + D[2] * z; o[c * 4 + 3] = 0; }
  o[12] = p.x + D[7]; o[13] = p.y + D[6]; o[14] = p.z + D[8]; o[15] = 1; ballMesh.matrixAutoUpdate = false; ballMesh.matrixWorldNeedsUpdate = true;   // 只有遊戲自己畫圖時才接手球的矩陣；動作室（tools/athletes/team.js）不經過這裡，照舊用 position／rotation 擺球
}
const ringTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.translate(128, 128); g.lineWidth = 12; g.strokeStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(0, 0, 92, 0, 7); g.stroke(); g.lineWidth = 26; g.strokeStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.arc(0, 0, 92, 0, 7); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, 126); g.lineTo(-17, 101); g.lineTo(17, 101); g.fill(); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t; })();
const ring = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, depthWrite: false, color: 0xffd23a, toneMapped: false })); ring.position.y = 0.012; ring.renderOrder = 3; scene.add(ring);

// 完美出手才有的淡綠色尾光（由粗到細、越舊越淡，永遠面向鏡頭）
const TN = 16, trail = (() => { const g = new THREE.BufferGeometry(), idx = []; for (let i = 0; i < TN - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TN * 6), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TN * 8), 4)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); m.frustumCulled = false; m.renderOrder = 4; m.visible = false; m.pts = []; m.a = 0; scene.add(m); return m; })();
function updateTrail(dt) {
  const T = trail, on = ball.state === 'shot' && !ball.missed && ball.shot && ball.shot.glow; if (on && !T.on) { T.pts.length = 0; T.a = 1; } T.on = on; if (!on) T.a = Math.max(0, T.a - dt * 4); T.visible = T.a > 0 && T.pts.length > 2; if (!on && !T.a) return;
  if (on && dt > 0) { T.pts.unshift(ball.pos.clone()); if (T.pts.length > TN) T.pts.length = TN; } if (T.pts.length < 3) return;
  const P = T.geometry.attributes.position.array, C = T.geometry.attributes.color.array; for (let i = 0; i < TN; i++) { const j = Math.min(i, T.pts.length - 1), p = T.pts[j], q = T.pts[Math.max(0, j - 1)], r = T.pts[Math.min(T.pts.length - 1, j + 1)], k = 1 - i / (TN - 1), w = BALL_R * 0.82 * k; _cp.copy(q).sub(r); _cl.copy(camera.position).sub(p); _cp.cross(_cl); const L = _cp.length() || 1; _cp.multiplyScalar(w / L);
    for (let s = 0; s < 2; s++) { const o = (i * 2 + s) * 3, c = (i * 2 + s) * 4, g = s ? -1 : 1; P[o] = p.x + _cp.x * g; P[o + 1] = p.y + _cp.y * g; P[o + 2] = p.z + _cp.z * g; C[c] = 0.25; C[c + 1] = 1; C[c + 2] = 0.42; C[c + 3] = j < i ? 0 : 0.42 * k * k * T.a; } }
  T.geometry.attributes.position.needsUpdate = T.geometry.attributes.color.needsUpdate = true;
}
// ================= 畫面 =================
let realDt = 1 / 60, lodT = 0;
// 籃網附近的手、前臂、頭：給籃網碰撞用
const NETB = [], NB_S = [[BN.LHand, 0.07, 0], [BN.RHand, 0.07, 0], [BN.LHand, 0.058, 0.5], [BN.RHand, 0.058, 0.5], [BN.LForeArm, 0.062, 0], [BN.RForeArm, 0.062, 0], [BN.Head, 0.125, -1]];
function netBodies() { let n = 0; for (const p of players) { if (!p.A || Math.abs(Math.abs(p.pos.x) - BASKET_X) > 1.5 || Math.abs(p.pos.z) > 1.4) continue; const P = p.A.body.P, k = p.A.k; for (const [b, r, m] of NB_S) { let x = P[b*3], y = P[b*3+1], z = P[b*3+2]; if (m > 0) { const e = b - 1; x = lerp(x, P[e*3], m); y = lerp(y, P[e*3+1], m); z = lerp(z, P[e*3+2], m); } else if (m < 0) y += 0.09 * k; if (y < RIM_H - 0.65 || y > RIM_H + 0.15) continue; const q = NETB[n] || (NETB[n] = [0, 0, 0, 0]); q[0] = x; q[1] = y; q[2] = z; q[3] = r * k; n++; } } NETB.length = n; return NETB; }
function stageStep(dt) { stage.cam = camera; stage.update(dt, { match:S, tracking:followView.active, grip: players.find(p=>p.dunk?.grip && (p.action==="hang" || p.unhook))?.dunk, near: netBodies(), ball: ball, hang: players.find(p => p.action === 'hang'), rimFlex, basketX, crowdFade: Math.max(CAM.crowdFade, S.phase==='practice' ? .8*(CAM.handle || 0) : 0), focus: CAM.x }); rimFlex[0] = Math.max(0, rimFlex[0] - dt); rimFlex[1] = Math.max(0, rimFlex[1] - dt); }
// Keep the team and the floor in one full-resolution pass. Reserve
// the depth-of-field composite for individual player portraits.
function renderLineup(){
  if(!showcase){stage.render(camera);return}
  const front=[...UIB.filter(m=>m.visible)];
  for(const team of roster)for(const p of team){
    const group=p.A?.body.group;
    if(group?.visible)front.push(group);
  }
  const mask=[];
  for(const obj of front)obj.traverse(m=>{
    if(m.isMesh&&!m.layers.isEnabled(4)){mask.push(m);m.layers.enable(4)}
  });
  const prev=stage.fgNow,blur=stage.dof;
  stage.fgNow=front;
  stage.blur(showcase.close?1.24:.86);
  try{stage.render(camera)}
  finally{
    stage.fgNow=prev;stage.blur(blur);
    for(const m of mask)m.layers.disable(4);
  }
}
// ================= 模型與布料的精細度：看人在畫面裡有多大 =================
// 布料是整個遊戲最吃 CPU 的東西：完整版（全部頂點＋三角形級的縫合檢查）一個人一次要 8 毫秒，一格 60 張只有 16 毫秒。
// near＝特寫、重播、灌籃特寫、練習近看、標題（人高超過畫面的一半；比賽進行中的轉播鏡頭一律不算，推近籃框時也不會突然變重）：完整模型、完整布料、縫合檢查。
// 比賽轉播鏡頭（人高約畫面的三成，手機上兩百多個像素）：輕量模型＋只算輕量模型用到的頂點，不做縫合檢查（修正量不到一個像素）。
// 大螢幕上人比較大：完整模型、布料全算、不做縫合檢查。test/perf.py 會量每一格的運算時間，超過就不過
const CLOTH = { due: [], full: false, slow: 1 };   // slow：測試用，當成慢幾倍的手機；full：測試用，不管多遠都用完整版（test/pair_court.py 查近身布料時打開）
function bodyDetail(ph) {
  const t = 2 * Math.tan(camera.fov * D2R / 2), h = renderer.domElement.height, play = ['live', 'inbound', 'dead', 'ft', 'tipoff'].includes(ph) && !CIN.p && !CU.p && !S.boothOn;
  const next = !CU.p && CU.q.length && cuOK() ? CU.q[0][0] : null;   // 下一個要特寫的人：球衣先開始完整計算，鏡頭切過去時已經穩定
  for (const p of courtPeople) if (p.A) {
    const b = p.A.body, d = hyp(p.pos.x - camera.position.x, camera.position.y - 1, p.pos.z - camera.position.z), tall = b.c.H / (t * d), px = tall * h;
    // 比賽中不在畫面裡的人不送去畫（陰影、倒影也一起省），留兩成多的邊；板凳和場邊的人看不到時動作也算得比較疏（seen，見 12b_side.js）
    b.seen = true; if (play) { const c = _cl.copy(p.pos); c.y = 1; c.project(camera); if (Math.abs(c.x) > 1.25 || Math.abs(c.y) > 1.6 || c.z > 1) { b.seen = false; b.group.visible = false; } }
    if (p.staff || !p.onCourt || !b.cloth) { if (b.cloth && b.cloth.active) { b.cloth.reset(); b.clothAttr.array.fill(0); b.uploadFabric(); b.clearSeams(); b.near = b.dense = false; } b.lod(px > 330 ? 0 : 2); continue; }
    b.near = CLOTH.full || p === next || !play && (!CU.p || CU.p === p) && (ph === 'title' || tall > (b.near ? 0.46 : 0.52)); b.fine = b.near ? 2 : px > (b.fine ? 390 : 430) ? 1 : 0;
    // Keep exposed joints round at phone scale. The fabric, court
    // shadows and floor reflection keep their original resolution.
    const focus=px > (b.focus?149:168) || tall > (b.focus?.225:.25);
    b.lod(b.fine && b.dense ? 0 : 2,focus); if (!b.near) b.clearSeams();   // dense：精細模型的球衣點都算過了才換上去；先換模型的話，沒算到的點停在舊位置，下襬會像被撕破（test/fabric_lod.py）
  }
}
// 布料排隊算：拿球、跳起來、正在做動作的人約每 1/30 秒一次，其他人約每 1/16 秒一次，近拍每一格都算；一格最多算固定的量，不會突然卡一下
function stepCloth(dt, ph) {
  const L = ph === 'title' && showcase ? [showcase.player] : players, Q = CLOTH.due; Q.length = 0;
  for (const p of L) if (p.A) {
    const b = p.A.body, u = b.mat.userData.u.uBall.value; u.set(ball.pos.x, ball.pos.y, ball.pos.z, ballMesh.visible ? BALL_R : 0); if (!b.cloth || !b.group.visible || S.paused || !(dt > 0)) continue;
    b.fabricTime = (b.fabricTime || 0) + dt;
    // 標題畫面鏡頭在兩隊之間平移：畫面外的先不算，進畫面前重新開始
    if (ph === 'title' && !showcase && camera.position.z > 5) { const c = _cl.copy(p.pos); c.y = 1; c.project(camera); if (Math.abs(c.x) > 1.31 || c.z > 1) { b.fabricTime = 0; b.cloth.reset(); continue; } }
    const busy = p.A.bl.on || p.action || p.jy > 0.04 || p === ctrl, gap = b.near ? (ph === 'title' && !showcase || ph === 'intro' ? 0.045 : 0.001) : busy ? 0.030 : 0.060;
    b.clothDue = !b.cloth.active ? 99 : b.fabricTime / gap + (b.near ? 9 : 0); if (b.clothDue >= 1) Q.push(b);
  }
  Q.sort((a, b) => b.clothDue - a.clothDue); let room = ['live', 'inbound', 'dead', 'ft'].includes(ph) && !CU.p && !CIN.p && !CLOTH.full ? EASE.lv && dt < 0.028 ? 3 - EASE.lv : EASE.lv ? 2 : 3 : CLOTH.full ? 99 : 4; const full = room;   // 額度：近拍算 3、完整不縫合算 2、比賽距離算 1
  for (const b of Q) {
    const cost = b.near ? 3 : b.fine ? 2 : 1; if (room < cost && room < full) continue;
    // 近拍的縫合檢查算太久（手腳壓著衣服要重算很多次）：整件衣服晚幾格再算。布料和修正一定要同一刻一起更新，只停修正的話皮膚會透出來（test/skin_poke.py）
    if (b.near && b.clothRest > 0 && !CLOTH.full) { b.clothRest--; continue; }
    // Use the pose's four moisture channels, including interpolated replay frames.
    b.cloth.wet = b.mat.userData.u.uClothWet.value;
    room -= cost; const t0 = b.near ? performance.now() : 0; b.updateFabric(b.fabricTime, ball.pos, true, b.near ? 2 : b.fine); b.dense = b.near || !!b.fine; b.fabricTime = 0;
    if (b.near) b.clothRest = Math.min(3, Math.floor((performance.now() - t0) * CLOTH.slow / 14));
  }
}
function render(dt) {
  viewWidth=innerWidth;viewHeight=innerHeight;
  const ph = S.phase, replay = ph === 'replay'; if (!replay && !S.paused && !LINK.guest) { spinBall(dt); ballShape(dt); } ballMesh.position.copy(ball.pos); ballMatrix(); ballMesh.visible = ball.pos.y > -1 && ph !== 'timeout' /* 暫停時球收起來，不會停在半空中 */; if (['live', 'inbound', 'tipoff', 'dead'].includes(ph) && !S.paused && !LINK.guest) recordFrame(dt);
  for (const p of courtPeople) if (p.A) p.A.body.group.visible = !p.hidden && !(replay && !p.onCourt && !p.staff && p.walkTo) && !(replay && S.replay && (S.replay.hide && S.replay.hide.has(p) || tooClose(p))) && (ph !== 'title' || p.onCourt);
  if(ph==='title' && showcase){
    for(const team of roster)for(const p of team)if(p.A)p.A.body.group.visible=p===showcase.player;
  }
  // Give the team presentation a cold edge light. Restore normal court
  // lighting before the first play and before any ink cinematics.
  if((ph==='title')!==!!stage.lineup){
    const {back,side}=stage.lights;
    if(ph==='title'){
      stage.lineup=[back.intensity,side.intensity];
      back.intensity*=1.14;side.intensity*=.86;
    }else{
      [back.intensity,side.intensity]=stage.lineup;stage.lineup=null;
    }
  }
  updateCamera(realDt); camera.updateMatrixWorld(); rimPoints(); updateTrail(S.paused ? 0 : dt);
  bodyDetail(ph); stepCloth(dt, ph);
  const presentation=!!CU.p || (ph==='ft' && (S.ft?.stage==='setup' || S.ft?.stage==='between'));
  ring.visible = !presentation && !AUTO && !!ctrl && !['title', 'break', 'over', 'replay', 'intro', 'timeout'].includes(ph); if (ctrl) { ring.position.x = ctrl.pos.x; ring.position.z = ctrl.pos.z; ring.rotation.y = ctrl.facing; ring.material.opacity = 0.9 * (1 - Math.min(0.6, ctrl.jy)); } linkRings();
  cineClear(); updateFaces(realDt || dt); uiBalls(); updateHair(S.paused || replay ? 0 : dt); updateProps(); stage.bodies.length = 0; for (const p of courtPeople) if (p.A && p.A.body.group.visible) stage.bodies.push(p.A.body);
  stageStep(dt);
  // Changing a class, even to the same value, invalidates the HUD layout.
  const letter=$('letterbox'),skip=$('skip'),cine=replay || ph==='intro';
  const boxClass=cine?'on':'',skipClass=cine || (ph==='timeout' && S.showT>0) || (ph==='break' && S.brkT>0)?'on':'';
  if(letter.className!==boxClass)letter.className=boxClass;
  document.body.classList.toggle('cine',cine);
  // The drive and steal buttons otherwise overlap the official's arms.
  // Restore input on the same frame the shooter secures the ball.
  document.body.classList.toggle('officiating',presentation);
  document.body.classList.toggle('atLine',ph==='ft' && S.ft?.stage==='aim');
  if(skip.className!==skipClass)skip.className=skipClass;
  const m = $('meter'); S.meterHold = (S.meterHold || 0) - realDt; const sh = ctrl && ctrl.sh; const metering = ctrl && isUser(ctrl) && ((sh && !sh.tap && (!ctrl.released || ball.shot?.late?.q===sh) && ['shoot', 'ftshoot', 'layup'].includes(ctrl.action)) || S.meterHold > 0);
  if (metering) { const P0 = ctrl.A.body.P, v = _cl.set(P0[0], P0[1] + 0.15, P0[2]).project(camera), x = (v.x + 1) / 2 * viewWidth, y = (1 - v.y) / 2 * viewHeight, v2 = _cl.set(P0[0], P0[1] + 1.15, P0[2]).project(camera), hp = Math.abs((1 - v2.y) / 2 * viewHeight - y), k = clamp(hp * 1.95 / 128, 0.72, 1.35); m.style.transform = `translate(${(x + hp * 0.42 - 14 * k).toFixed(1)}px,${y.toFixed(1)}px) scale(${k.toFixed(3)})`; if(m.style.display!=='block')m.style.display='block'; if(sh && (!ctrl.released || ball.shot?.late?.q===sh)){
    sh.shown=Math.min(sh.R,sh.up??sh.t);setMeter(sh.shown/sh.R);
  } } else if(m.style.display!=='none')m.style.display='none';
  if(ph!=='title'){
    const clock=fmtClock(S.clock),q=syncBoard(clock);
    stage.setScore({names:[TEAM_INFO[0].name,TEAM_INFO[1].name],score:S.score,q,clock,
      colors:[PALETTE[S.colors[0]].ui,PALETTE[S.colors[1]].ui]});
  }
  let look; if (ph === 'timeout' || ph === 'break') look = [0, 1.7, 7.5, 0, 1.2, 0]; else { const f = ball.holder ? ball.holder.pos : ball.pos; look = [clamp(f.x, -11, 11) * 0.85, 2.4, f.z + 6.5, f.x, 1.3, f.z]; } stage.feed(look); if (!CIN.cover) { if(ph==='title' && SET.quality!=='low')renderLineup();else stage.render(camera); } cineDraw();
}
let resK = 1; // 動態解析度倍率（主迴圈依流暢度調整）
function applyQuality() { renderer.shadowMap.enabled = SET.quality !== 'low'; if (stage) stage.quality(SET.quality); resize(); }
function resize() {
  viewWidth=innerWidth;viewHeight=innerHeight;
  const ratio=params.has('pr') ? +params.get('pr') : PR()*resK;
  if(renderer.getPixelRatio()!==ratio)renderer.setPixelRatio(ratio);
  renderer.setSize(viewWidth,viewHeight);
  if(stage)stage.resize();
}
addEventListener('resize', resize);
// 轉橫、網址列出現或收起來之後，Safari 會把整頁推開一小段，按鍵看得到卻按不到：推回原位
const settleView = () => { const v = window.visualViewport; if (window.scrollX || window.scrollY || v && (v.offsetTop > 1 || v.offsetLeft > 1)) window.scrollTo(0, 0); };
if (IOS) for (const [o, n] of [[window, 'resize'], [window, 'orientationchange'], [window.visualViewport, 'resize'], [window.visualViewport, 'scroll']]) o?.addEventListener(n, () => { if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) return; settleView(); setTimeout(() => { settleView(); if (viewWidth !== innerWidth || viewHeight !== innerHeight) resize(); }, 350); });

// ================= 連線（兩支手機一起打） =================
// 房主的手機跑整場比賽；其他手機（客人，最多九支，跟房主同隊或對面那隊都可以）不算比賽，只把房主送來的姿勢、球、比分畫出來，並把自己的搖桿和按鍵送回去。
// 走重播那條路：畫面只需要每個人的骨架。姿勢每秒送 20 次（掉一包沒關係，下一包補上），比分、聲音、按鍵走「一定送到」的通道。
const LINK = { host: false, guest: false, vs: false, tr: null, seat: null, taken: [], ev: [], acc: 0, sAcc: 0, inAcc: 0, seq: 0, last: '', buf: [], jobs: [], off: null, delay: 0.1, rt: null, gone: 0, ids: '', in_: '' };
const LACT = ['', 'shoot', 'ftshoot', 'layup', 'dunk', 'hang', 'pass', 'dunkcatch', 'move', 'steal', 'block', 'contest', 'rebound', 'pickup', 'dive', 'save', 'fall', 'getup', 'fake', 'pfake', 'jab', 'gest', 'tipset', 'other'], LPH = ['live', 'dead', 'inbound', 'ft', 'tipoff', 'break', 'over', 'timeout', 'intro', 'title', 'replay'], LBS = ['held', 'pass', 'shot', 'loose', 'dead'];
const linked = () => LINK.host || LINK.guest;
const pid = p => !p ? 255 : p.kind === 'ref' ? 64 + refs.indexOf(p) : p.team * 32 + roster[p.team].indexOf(p), byPid = i => i === 255 ? null : i >= 64 ? refs[i - 64] : roster[i >> 5] && roster[i >> 5][i & 31];
const LHEAD = linkPose.HEAD;
// 這個人是不是已經有別的真人在操作
const takenBy = p => LINK.guest ? LINK.taken.includes(pid(p)) : humans.length > 0 && isUser(p);
// ---- 房主 ----
// 每位客人一個座位：{p 操作的球員, inp 他的按鍵, tr 他的通道, team, name}。humans 就是這些座位
const linkVersion = 5;
function linkHost(list) { Object.assign(LINK, { host: true, guest: false, vs: false, tr: null, ev: [], last: '', seq: 0, acc: 0, sAcc: 0 }); humans.length = 0; S.tacBy = [false, false]; hookSounds(); for (const g of list) addSeat(g); }
function addSeat(g) {
  const seat = { p: null, inp: { x: 0, z: 0, mag: 0 }, tr: g.tr, team: g.team, name: g.name || '', heard: performance.now(), inSeq: null }; g.tr.onmsg = m => hostMsg(seat, m); humans.push(seat); LINK.seat = humans[0]; seatPick(seat); LINK.vs = humans.some(h => h.team === 1); LINK.last = '';
  seat.tr.send(JSON.stringify({ k: 'hi', v: linkVersion, clubs: S.clubs, colors: S.colors, qlen: S.qlen, team: g.team }), true); return seat;
}
// 給這位客人一個還沒有真人操作的球員（換場、重新開賽、球員下場時也用）；輪到第幾位就拿第幾個位置
function seatPick(seat) { const L = teams[seat.team].filter(q => q && q !== ctrl && !humans.some(h => h !== seat && h.p === q));
  if(S.phase==='tipoff' && seat.team===1 && L.includes(teams[1][4]))seat.p=teams[1][4];
  else seat.p=(seat.team===0?L.find(q=>q.role>0):L[0]) || L[0] || null;
}
function dropSeat(seat, msg) { const k = humans.indexOf(seat); if (k < 0) return; humans.splice(k, 1); seat.p = null; seat.gone = true; try { seat.tr.close(); } catch (e) { } LINK.seat = humans[0] || null; LINK.vs = humans.some(h => h.team === 1); if (msg) say((seat.name || '朋友') + msg); roomView(); }
function linkSend(o, to) { const d = JSON.stringify(o); if (LINK.guest) { if (LINK.tr) LINK.tr.send(d, true); } else if (to) { if (to.tr) to.tr.send(d, true); } else for (const h of humans) if (h.tr) h.tr.send(d, true); }
const tellSeat = (h, m) => linkSend({ k: 'msg', m }, h);
function linkEvent(name, args) { if (LINK.host && LINK.ev.length < 60) LINK.ev.push([name, args]); }
// 聲音：房主這邊算比賽時叫到的音效，記下名字和參數，客人那邊照樣播
const LSKIP = new Set(['pressure', 'courtFeet', 'init', 'setCrowd', 'update', 'tick']); let soundsHooked = false;
const lenc = a => a == null || typeof a === 'number' || typeof a === 'string' || typeof a === 'boolean' ? typeof a === 'number' ? Math.round(a * 1000) / 1000 : a : a === ball ? { B: 1 } : a === camera ? { C: 1 } : a.num != null && a.team != null ? { p: pid(a) } : typeof a.x === 'number' && typeof a.z === 'number' ? { v: [a.x, a.y || 0, a.z].map(n => Math.round(n * 100) / 100) } : null;
const ldec = a => a == null || typeof a !== 'object' ? a : a.B ? ball : a.C ? camera : a.p != null ? byPid(a.p) : a.v ? new THREE.Vector3(...a.v) : null;
function hookSounds() {
  if (soundsHooked) return; soundsHooked = true;
  for (const k of Object.keys(sfx)) { const f = sfx[k]; if (typeof f !== 'function' || LSKIP.has(k)) continue; sfx[k] = function (...a) { if (LINK.host && LINK.sim) linkEvent('s.' + k, a.map(lenc)); return f.apply(this, a); }; }
  for (const k of ['cheer', 'clearRibbon', 'scoreRibbon']) { const f = stage[k]; if (typeof f === 'function') stage[k] = function (...a) { if (LINK.host && LINK.sim) linkEvent('g.' + k, a.map(lenc)); return f.apply(this, a); }; }
  const c = extras.cheer; extras.cheer = function (b) { if (LINK.host && LINK.sim) linkEvent('x.cheer', [!!b]); return c.call(this, b); };
}
function hostMsg(seat, m) {
  const I = seat.inp; seat.heard = performance.now(); if (seat.gone) return;
  if (typeof m !== 'string') { const v = new DataView(m); if (v.getUint8(0) !== 2) return; const q = v.getUint16(1, true); if (seat.inSeq != null && ((q - seat.inSeq) & 65535) > 32768) return; seat.inSeq = q; const f = v.getUint8(5); I.x = v.getInt8(3) / 127; I.z = v.getInt8(4) / 127; I.mag = Math.min(1, hyp(I.x, I.z)); I.sprintHeld = !!(f & 1); I.b1 = !!(f & 2); I.b3 = !!(f & 4); I.idleT = v.getUint8(6) / 20; return; }
  const o = JSON.parse(m);
  if (o.k === 'in') {
    for(const n of o.e){
      if(!['b1Down','b1Up','b2Down','b4Down','passLob','footHold','dashNew'].includes(n))continue;
      if(n==='b1Down'){
        seat.jumpAt=null;
        if(o.jump!=null){
          // A delayed press from the circle must never become a shot.
          if(S.phase!=='tipoff' || seat.p?.idx!==4 || !Number.isFinite(o.jump) || o.jump<S.tip.since)continue;
          seat.jumpAt=o.jump;
        }
      }
      I[n]=true;
    }
    if (o.up != null) I.upT = o.up; if (o.lob === true) I.lob = true; else if (o.lob != null) I.lob = byPid(o.lob); }
  else if (o.k === 'pi') linkSend({ k: 'po', t: o.t }, seat);
  else if (o.k === 'bye') dropSeat(seat, '離開了，改由電腦操作他的球員');
  else if (o.k === 'tap') asSeat(seat, () => tapDo(byPid(o.p)));
  else if (o.k === 'tac') { const t = seat.team; if (o.o === 'o' && PLAY_NAMES[o.v]) S.play[t] = o.v; else if (o.o === 'd' && DEF_NAMES[o.v]) { S.defense[t] = o.v; S.tacBy[t] = true; } renderTac(); for (const h of humans) if (h.team === t) tellSeat(h, (o.o === 'o' ? '進攻：' + PLAY_NAMES[S.play[t]] : '防守：' + DEF_NAMES[S.defense[t]])); }
  else if (o.k === 'cont' && S.phase === 'break') { $('brk').classList.remove('show'); continueBreak(); }
}
const _lbuf = new ArrayBuffer(LHEAD + 16 * linkPose.PERSON), _lv = new DataView(_lbuf), _lx = { kit: [0, 0, 0, 0, 0] };
function hostSnapshot() {
  const L = []; for (const p of players) if (p.A && !p.hidden) L.push(p); for (const p of refs) if (p.A && !p.hidden) L.push(p); const v = _lv, q16 = (o, x, k) => v.setInt16(o, clamp(Math.round(x * k), -32767, 32767), true);
  v.setUint8(0, 1); v.setUint8(1, L.length); v.setUint16(2, LINK.seq = LINK.seq + 1 & 65535, true); v.setUint32(4, performance.now() >>> 0, true); q16(8, ball.pos.x, 1900); q16(10, ball.pos.y, 3000); q16(12, ball.pos.z, 1900);
  const Q = ballMesh.quaternion; [Q.x, Q.y, Q.z, Q.w].forEach((x, i) => v.setInt8(14 + i, Math.round(x * 127))); for (let i = 0; i < 9; i++) v.setInt8(18 + i, clamp(Math.round(BSH.d[i] * 63), -127, 127));
  // The first catch can be a snapshot ahead of the state message.
  // Two spare bits keep the live possession light on the same frame
  // as the hands. Zero still means no information on older hosts.
  const control=S.phase==='live'?(S.poss+2)<<3:0;
  v.setUint8(27, Math.max(0, LBS.indexOf(ball.state))); v.setUint8(28, pid(ball.holder)); v.setUint8(29, 255); v.setUint8(30, pid(ctrl)); v.setUint8(31, (S.paused ? 1 : 0) | (ball.pass && ball.pass.lob ? 2 : 0) | (ball.missed ? 4 : 0) | control); v.setUint16(32, clamp(S.clock * 50, 0, 65535), true); v.setUint16(34, clamp(S.shotClock * 500, 0, 65535), true);
  v.setUint8(37, Math.max(0, LPH.indexOf(S.phase))); v.setUint8(44, humans.length + 1); v.setUint8(45, pid(ctrl)); humans.forEach((h, i) => v.setUint8(46 + i, pid(h.p)));
  // Seats use bytes 45..54 (host plus up to nine guests). A turn
  // back to a receiver or a miss needs to lead the guest's camera
  // before the next possession. Use the reserved header, same length.
  // Older hosts send zero, older guests simply ignore these bytes.
  const pass=ball.state==='pass' && ball.pass;
  const shot=(ball.state==='shot' || ball.missed) && ball.shot;
  const delivery=S.phase==='ft' && deliveryView();
  if(delivery){
    // Same 62-byte header. Time relative to the bounce in 1/300 s,
    // with -128 reserved for the grip before and after the pass.
    const b=S.ft.b;
    v.setUint8(55,4);
    v.setInt8(56,b?.to?Math.round((b.t-b.floor)*300):-128);
    q16(57,delivery.x,1000);q16(59,delivery.z,1000);
    v.setUint8(61,clamp(Math.ceil((delivery.width-7.58)*25),0,255));
  }else if(pass?.tgt){
    v.setUint8(55,pass.deflected ? 3 : 1);v.setUint8(56,pid(pass.from));
    q16(57,pass.tgt.x,1000);q16(59,pass.tgt.z,1000);
  }else if(shot?.shooter){
    v.setUint8(55,2);v.setUint8(56,pid(shot.shooter));
    q16(57,shot.t,1000);
  }else v.setUint8(55,0);
  let o = LHEAD; for (const p of L) { const b = p.A.body, u = b.mat.userData.u; _lx.id = pid(p); _lx.body = b; _lx.E = p.face && p.face.E; const K = _lx.kit; if (u && u.uSway) { u.uSway.value.toArray(K); K[3] = u.uHem.value.z; K[4] = u.uHem.value.w; } else K.fill(0); _lx.yaw = wrap(p.facing); _lx.vx = p.vel.x; _lx.vz = p.vel.z; _lx.jy = Math.max(0, p.jy || 0); const a = LACT.indexOf(p.action || ''); _lx.act = a < 0 ? LACT.length - 1 : a; _lx.sta = p.sta ?? 1; _lx.flags = (p.drib ? 1 : 0) | (p.usedDrib ? 2 : 0) | (p.post ? 4 : 0) | (p.mv ? 8 : 0) | (p.holdT > 0.3 ? 16 : 0); _lx.ox = p.pos.x - b.P[0]; _lx.oz = p.pos.z - b.P[2]; o = linkPose.packPerson(v, o, _lx); }
  return o;
}
// 每位客人的那一小段不一樣：他操作誰、他的力道條
function seatHead(h) { const v = _lv, g = h.p, sh = g && g.sh; v.setUint8(29, pid(g)); v.setUint8(36, (g && (shotOnPass(g) || ball.state==='pass' && expectCatch(ball.pass,g)) ? 16 : 0) | (sh ? 1 | (sh.tap ? 2 : 0) | (g.released && ball.shot?.late?.q !== sh ? 4 : 0) | (sh.up != null ? 8 : 0) | (sh.deep ? 32 : 0) : 0)); v.setUint16(38, sh ? clamp(sh.t * 1000, 0, 65535) : 0, true); v.setUint16(40, sh ? clamp(sh.R * 1000, 0, 65535) : 0, true); v.setUint16(42, sh ? clamp(sh.win * 10000, 0, 65535) : 0, true); }
function hostState() {
  const ib = S.ib, ft = S.ft, n = S.next; return { ph: S.phase, q: S.quarter, ql: S.qlen, sc: S.score, po: S.poss, at: S.attack, fc: S.fc, tf: S.teamFouls, lf: S.lateFouls, to: S.timeouts, run: S.run, rc: S.runClock, pe: S.pendingEnd, md: S.mode, col: S.colors, tm: teams.map(t => t.map(pid)), df: S.defense, pl: S.play,
    ib: ib ? { team: ib.team, step: ib.step, at: !!ib.at, th: pid(ib.thrower), re: pid(ib.receiver), kind: ib.kind, spot: ib.spot && {x:ib.spot.x,z:ib.spot.z} } : null, ft: ft ? { team: ft.team, k: ft.k, n: ft.n, stage: ft.stage, sh: pid(ft.shooter) } : null, nx: n && n !== 'end' ? { team: n.team, ft: !!n.ft, live: !!n.live } : n, tip: S.phase==='tipoff' && S.tip ? { tossed:S.tip.tossed, auto:S.tip.auto } : null, sT: S.showT > 0 ? 1 : 0, brk: $('brk').classList.contains('show') ? 1 : 0, nm: ['', ...humans.map(h => h.name)],  goal: S.goal ? { side: S.goal.side, pts: S.goal.pts, finish: S.goal.finish, phase: S.goal.phase } : null };
}
function linkHostFrame(dt) {
  if (!LINK.host) return; for (const h of humans.slice()) { if (h.tr.pump) h.tr.pump(); if (h.p && !h.p.onCourt || !h.p) seatPick(h); } if (!humans.length) { LINK.ev.length = 0; return; }
  const gap = humans.length > 3 ? 0.0655 : 0.0485; LINK.acc += dt; LINK.sAcc += dt; if (LINK.acc >= gap) { LINK.acc = LINK.acc > 0.2 ? 0 : LINK.acc - gap; const n = hostSnapshot(); for (const h of humans) { seatHead(h); h.tr.send(_lbuf.slice(0, n), false); } }
  if (LINK.sAcc >= 0.05) { LINK.sAcc = 0; const s = JSON.stringify(hostState()), o = { k: 's', t: Math.round(performance.now()) }; let go = false; if (s !== LINK.last) { const was = LINK.last && JSON.parse(LINK.last); LINK.last = s; o.s = JSON.parse(s); go = true; if (!was) o.box = hostBox(); if ((o.s.ph === 'break' || o.s.ph === 'over') && (!was || was.ph !== o.s.ph)) o.box = hostBox(); } if (LINK.ev.length) { o.e = LINK.ev; LINK.ev = []; go = true; } if (go) linkSend(o); }
}
const hostBox = () => ({ st: roster.map(t => t.map(p => p.st)), stats: S.stats, title: $('brkTitle').textContent, sub: $('brkSub').textContent, shots: S.shots });
// ---- 客人 ----
function linkGuest(tr) {
  LINK.delivery=null;
  LINK.lens={tgt:{}};
  Object.assign(LINK, { guest: true, host: false, vs: false, taken: [], tr, buf: [], jobs: [], off: null, rt: null, ids: '', gone: 0 }); tr.onmsg = guestMsg; endLobBreak(); exitSolo(); newGameView();
}
// 客人的畫面準備：收掉選單、顯示比分列，球員先放到場上等第一包
function newGameView() { S.mode = 'game'; S.phase = 'tipoff'; S.poss=-1; S.tip=null; S.paused = false; S.replay = S.ib = S.ft = S.goal = null; for (const p of players) p.action = null; $('title').classList.remove('show'); $('brk').classList.remove('show'); $('hud').classList.add('show'); CAM.cut = true; }
function guestMsg(m) {
  const now = performance.now(); LINK.heard = now; if (typeof m === 'string') { const o = JSON.parse(m); if (o.k === 'hi') { LINK.team = o.team || 0; S.qlen = o.qlen; if (o.colors) { S.colors = o.colors; applyTeamColors(); } } else if (o.k === 's') LINK.jobs.push(o); else if (o.k === 'po') { const r = (now - o.t) / 1000; LINK.rtt = LINK.rtt == null ? r : lerp(LINK.rtt, r, 0.25); } else if (o.k === 'bye') linkEnd('房主離開了'); else if (o.k === 'msg') say(o.m); else if (o.k === 'bz') buzz(o.v); else if (o.k === 'meter') meterFlash(o.v); return; }
  const v = new DataView(m); if (v.getUint8(0) !== 1) return; const t = v.getUint32(4, true), B = LINK.buf, free = LINK.free || (LINK.free = []); if (B.length && t <= B[B.length - 1].t) return; const d = t - now; LINK.off = LINK.off == null ? d : Math.max(d, LINK.off - 0.05);   // 時差：用最快到的那幾包估，慢慢放鬆
  const f = free.pop() || { p: Array.from({ length: 16 }, linkPose.blankPerson), sq: new Float32Array(9), q: new THREE.Quaternion() }; f.t = t; f.n = v.getUint8(1); f.bx = v.getInt16(8, true) / 1900; f.by = v.getInt16(10, true) / 3000; f.bz = v.getInt16(12, true) / 1900; f.q.set(v.getInt8(14), v.getInt8(15), v.getInt8(16), v.getInt8(17)).normalize(); for (let i = 0; i < 9; i++) f.sq[i] = v.getInt8(18 + i) / 63;
  f.bs = v.getUint8(27); f.h = v.getUint8(28); f.me = v.getUint8(29); f.he = v.getUint8(30); f.fl = v.getUint8(31); f.clk = v.getUint16(32, true) / 50; f.shc = v.getUint16(34, true) / 500; f.hu = []; for (let i = 0, k = v.getUint8(44); i < k; i++) f.hu.push(v.getUint8(45 + i)); f.sh = v.getUint8(36); f.ph = v.getUint8(37); f.st = v.getUint16(38, true) / 1000; f.sR = v.getUint16(40, true) / 1000; f.sw = v.getUint16(42, true) / 10000;
  f.lens=v.getUint8(55);
  if(f.lens){
    if(f.lens===4){
      f.floorT=v.getInt8(56);
      f.width=7.58+v.getUint8(61)/25;
    }else f.subject=v.getUint8(56);
    f.lead=v.getInt16(57,true)/1000;
    f.wing=v.getInt16(59,true)/1000;
  }
  let o = LHEAD; for (let i = 0; i < f.n; i++) o = linkPose.readPerson(v, o, f.p[i]); B.push(f); while (B.length > 40) free.push(B.shift());
}
function guestInput(dt) {
  readInput(dt); const e = []; for (const n of ['b1Down', 'b1Up', 'b2Down', 'b4Down', 'passLob', 'footHold', 'dashNew']) if (inp[n]) e.push(n); if (e.length || inp.lob) linkSend({ k: 'in', e,
    jump:inp.b1Down && S.phase==='tipoff' ? Math.round(LINK.rt||0) : undefined,
    up: inp.b1Up && ctrl && ctrl.sh ? Math.round(ctrl.sh.t * 1000) / 1000 : undefined, lob: inp.lob ? inp.lob === true ? true : pid(inp.lob) : undefined });
  LINK.pAcc = (LINK.pAcc || 0) - dt; if (LINK.pAcc <= 0) { LINK.pAcc = 1; linkSend({ k: 'pi', t: performance.now() }); }
  LINK.inAcc += dt; const s = [inp.x, inp.z].map(x => Math.round(x * 24)).join() + inp.sprintHeld + inp.b1 + inp.b3; if (LINK.inAcc > 0.1 || LINK.inAcc > 0.03 && s !== LINK.in_) { LINK.inAcc = 0; LINK.in_ = s; const b = new ArrayBuffer(7), v = new DataView(b); v.setUint8(0, 2); v.setUint16(1, LINK.inSeq = (LINK.inSeq || 0) + 1 & 65535, true); v.setInt8(3, Math.round(inp.x * 127)); v.setInt8(4, Math.round(inp.z * 127)); v.setUint8(5, (inp.sprintHeld ? 1 : 0) | (inp.b1 ? 2 : 0) | (inp.b3 ? 4 : 0)); v.setUint8(6, Math.min(255, inp.idleT * 20)); LINK.tr.send(b, false); } clearEdges(inp);
}
function guestState(o) {
  if (o.box) { roster.forEach((t, i) => t.forEach((p, k) => { p.st = o.box.st[i][k]; })); S.stats = o.box.stats; S.shots = o.box.shots || []; }
  const s = o.s; if (s) {
    const was = S.phase; S.phase = s.ph; S.quarter = s.q; S.qlen = s.ql; S.score = s.sc; S.poss = s.po; S.attack = s.at; S.fc = s.fc; S.teamFouls = s.tf; S.lateFouls = s.lf || [0,0]; S.timeouts = s.to; S.run = s.run; S.runClock = s.rc; S.pendingEnd = s.pe; S.mode = s.md; if (S.defense.join() !== s.df.join() || S.play.join() !== s.pl.join()) { S.defense = s.df; S.play = s.pl; renderTac(); } LINK.names = s.nm; S.showT = s.sT; if (s.col[0] !== S.colors[0] || s.col[1] !== S.colors[1]) { S.colors = s.col; applyTeamColors(); }
    const ids = s.tm.join(); if (ids !== LINK.ids) { LINK.ids = ids; for (let t = 0; t < 2; t++) { const on = s.tm[t].map(byPid); for (const p of roster[t]) { const k = on.indexOf(p); if (k >= 0) { if (!p.onCourt) { clearBenchPose(p); p.walkTo = null; p.chair = -1; } p.onCourt = true; p.idx = k; } else { if (p.onCourt) { p.action = null; p.walkTo = null; } p.onCourt = false; p.idx = -1; if (p.chair < 0) benchSeat(p); } } } rebuildLists(); }
    S.ib = s.ib ? { ...s.ib, thrower: byPid(s.ib.th), receiver: byPid(s.ib.re) } : null; S.ft = s.ft ? { ...s.ft, shooter: byPid(s.ft.sh) } : null; S.next = s.nx; S.tip = s.tip; if (s.goal && (!S.goal || S.goal.pts !== s.goal.pts || S.goal.side !== s.goal.side)) S.goal = { ...s.goal, age: 0, slot: -1 }; else if (!s.goal) S.goal = null;
    if(was==='tipoff' && was!==S.phase)document.body.classList.remove('tiphint');
    if (was !== S.phase) CAM.cut = CAM.cut || ['break', 'timeout', 'tipoff'].includes(S.phase) || was === 'break' || was === 'timeout'; if (o.box && (s.ph === 'break' || s.ph === 'over')) { const won = s.sc[LINK.team] > s.sc[1 - LINK.team]; $('brkTitle').textContent = s.ph === 'over' ? won ? '勝利！' : '比賽結束' : o.box.title; $('brkSub').textContent = o.box.sub; boxTab = 0; renderBox(); $('brkBtn').textContent = s.ph === 'over' ? '等房主' : '繼續'; } $('brk').classList.toggle('show', !!s.brk);
  }
  for (const [n, a] of o.e || []) { const v = a.map(ldec); if (n.startsWith('s.')) { const f = sfx[n.slice(2)]; if (f) try { f.apply(sfx, v); } catch (e) { } } else if (n.startsWith('g.')) stage[n.slice(2)]?.(...v); else if (n === 'x.cheer') extras.cheer(v[0]); else if (n === 'say') utter(v[0], v[1], { txt: v[2] }); else if (n === 'seq') utterSeq(v[0], v[1].split('+')); }
}
const _lq = new THREE.Quaternion();
function linkGuestStep(dt) {
  if (LINK.tr.pump) LINK.tr.pump(); if (!LINK.guest) return;
  guestInput(dt); const B = LINK.buf; if (B.length < 2) return; const live = performance.now() + LINK.off, want = live - LINK.delay * 1000;
  LINK.rt = LINK.rt == null ? want : LINK.rt + dt * 1000 + clamp((want - LINK.rt - dt * 1000) * 0.06, -dt * 150, dt * 300); if (Math.abs(want - LINK.rt) > 600) LINK.rt = want; const rt = LINK.rt;
  while (LINK.jobs.length && LINK.jobs[0].t <= rt + 20) guestState(LINK.jobs.shift());
  while (B.length > 2 && B[1].t <= rt) LINK.free.push(B.shift()); const a = B[0], b = B[1], u = clamp((rt - a.t) / Math.max(1, b.t - a.t), 0, 1.25); LINK.starve = rt > b.t ? (LINK.starve || 0) + dt : 0; LINK.delay = clamp(LINK.delay + (LINK.starve > 0.03 ? dt * 0.25 : -dt * 0.004), 0.075, 0.25);
  const n = u < 0.5 ? a : b, same = a.n === b.n; ball.pos.set(lerp(a.bx, b.bx, u), Math.max(BALL_R * 0.9, lerp(a.by, b.by, u)), lerp(a.bz, b.bz, u)); ballMesh.quaternion.copy(a.q).slerp(_lq.copy(b.q), Math.min(1, u)); for (let i = 0; i < 9; i++) BSH.d[i] = lerp(a.sq[i], b.sq[i], Math.min(1, u)); const bdt = Math.max(0.02, (b.t - a.t) / 1000); ball.vel.set((b.bx - a.bx) / bdt, (b.by - a.by) / bdt, (b.bz - a.bz) / bdt);
  if(n.lens===4){
    const line=LINK.delivery??={};
    line.x=n.lead;line.z=n.wing;line.width=n.width;
    if(a.lens===4 && b.lens===4)linkPose.deliveryBall(a,b,u,ball.pos,BALL_R,G,dt,line);
  }else LINK.delivery=null;
  if(SET.view==='follow'){
    const cue=LINK.lens, who=n.lens && n.lens!==4 ? byPid(n.subject) : null;
    cue.deflected=n.lens===3;
    cue.from=n.lens===1 || cue.deflected ? who : null;
    cue.shooter=n.lens===2 ? who : null;
    if(cue.from){
      cue.tgt.x=n.lead;cue.tgt.z=n.wing;cue.lob=!!(n.fl&2);
    }else if(cue.shooter){
      cue.t=n.lead;cue.team=who.team;
    }
  }
  const control=(n.fl>>3)&3;
  if(control && S.phase==='live')S.poss=control-2;
  ball.state = S.phase==='tipoff' ? 'toss' : LBS[n.bs]; ball.holder = byPid(n.h); ball.missed = !!(n.fl & 4); ball.pass = n.fl & 2 ? { lob: true } : null; S.clock = n.clk; S.shotClock = n.shc; const paused = !!(n.fl & 1); if (paused !== S.paused) { S.paused = paused; say(paused ? '房主按了暫停' : '比賽繼續'); } ctrl = byPid(n.me) || ctrl; LINK.taken = n.hu;
  if(S.phase==='tipoff')document.body.classList.toggle('tiphint',ctrl?.idx===4 && !S.tip?.auto);
  for (let k = 0; k < b.n; k++) { const Y = b.p[k]; let X = same ? a.p[k] : null; if (!X || X.id !== Y.id) X = a.p.find((z, i) => i < a.n && z.id === Y.id) || Y; const p = byPid(Y.id); if (!p || !p.A) continue; const far = hyp(X.root[0] - Y.root[0], X.root[2] - Y.root[2]) > 1.2, w = far ? 1 : u, bd = p.A.body, an = p.A.an, Z = far ? Y : X; linkPose.posePerson(bd, Z, Y, w); bd.skin(); const U = bd.mat.userData.u;
    if (U && U.uSway) { U.uSway.value.set(lerp(Z.kit[0], Y.kit[0], w), lerp(Z.kit[1], Y.kit[1], w), lerp(Z.kit[2], Y.kit[2], w)); U.uHem.value.z = lerp(Z.kit[3], Y.kit[3], w); U.uHem.value.w = lerp(Z.kit[4], Y.kit[4], w); } const E = p.face && p.face.E; if (E) for (let q = 0; q < 6; q++) E[q].set(lerp(Z.E[q * 4], Y.E[q * 4], w), lerp(Z.E[q * 4 + 1], Y.E[q * 4 + 1], w), lerp(Z.E[q * 4 + 2], Y.E[q * 4 + 2], w), lerp(Z.E[q * 4 + 3], Y.E[q * 4 + 3], w));
    p.facing = wrap(Z.yaw + wrap(Y.yaw - Z.yaw) * w); p.pos.set(bd.P[0] + lerp(Z.ox, Y.ox, w), 0, bd.P[2] + lerp(Z.oz, Y.oz, w)); p.vel.set(Y.vx, 0, Y.vz); p.jy = lerp(Z.jy, Y.jy, w); an.root.x = p.pos.x; an.root.z = p.pos.z; an.root.yaw = p.facing; an.airH = p.jy; p.action = LACT[Y.act] || null; p.sta = Y.sta; p.drib = !!(Y.flags & 1); p.usedDrib = !!(Y.flags & 2); p.post = Y.flags & 4 ? p.post || {} : null; p.hidden = false; }
  LINK.catchShot=!!(n.sh&16);
  if (ctrl && n.sh & 1) { const q = ctrl.sh || (ctrl.sh = {}); q.t = Math.min(n.sR, n.st + (rt - n.t) / 1000 + LINK.delay + (LINK.rtt || 0.06)); q.R = n.sR; q.up = n.sh & 8 && q.shown != null ? q.shown : null; q.T = n.sR - LATE; q.win = n.sw; q.deep=!!(n.sh & 32); q.tap = !!(n.sh & 2); ctrl.released = !!(n.sh & 4); if (!q.zone) { q.zone = 1; setZone(q); } } else if (ctrl) ctrl.sh = null;
  S.gameT += dt; if (S.goal) { S.goal.age += dt; if (S.goal.age > 1.2) S.goal = null; } sfx.pressure(S, ball); if (!S.paused) sfx.courtFeet(players, dt, S.phase, camera, ball.pos, ctrl); updateBench(dt); extras.update(dt, S.phase === 'break' || S.phase === 'timeout'); castTick(dt);
}
function linkEnd(msg) {
  if(LINK.guest)document.body.classList.remove('tiphint');
  const was = linked(), g = LINK.guest; for (const h of humans.splice(0)) { h.gone = true; try { h.tr.close(); } catch (e) { } } if (LINK.tr) try { LINK.tr.close(); } catch (e) { } LINK.tr = LINK.seat = null; LINK.host = LINK.guest = LINK.vs = false; LINK.taken = []; closeRoom(); if (!was) return; if (msg) say(msg);
  if (g) { S.paused = false; $('hud').classList.remove('show'); $('brk').classList.remove('show'); $('pause').classList.remove('show', 'guest'); $('title').classList.add('show'); S.phase = 'title'; S.attack = [1, -1]; rebuildAfterSolo(); renderTac(); }
}
// 其他真人操作的球員腳下也有一圈，一人一個顏色（自己永遠是黃色）
const PCOL = [0xff8a3d, 0x4fd1ff, 0x7dff7a, 0xff6fae, 0xb48cff, 0xffffff, 0x35e0c0, 0xff5c5c, 0x9fb7ff, 0xd8ff5a], RING2 = [];
const pcss = i => '#' + PCOL[i % 10].toString(16).padStart(6, '0');
function linkRings() {
  const L = !linked() || !ring.visible ? [] : LINK.guest ? LINK.taken.map(byPid) : [ctrl, ...humans.map(h => h.p)]; for (let i = 0; i < Math.max(L.length, RING2.length); i++) { const p = L[i] !== ctrl ? L[i] : null; let m = RING2[i]; if (!p) { if (m) m.visible = false; continue; } if (!m) { m = RING2[i] = ring.clone(); m.material = ring.material.clone(); m.material.color.set(PCOL[i % 10]); m.scale.setScalar(0.86); scene.add(m); } m.visible = !p.hidden; m.position.set(p.pos.x, 0.011, p.pos.z); m.rotation.y = p.facing; m.material.opacity = 0.75 * (1 - Math.min(0.6, p.jy || 0)); }
}
// 測試用的傳輸：同一台電腦兩個分頁（?net=bc-host、?net=bc-guest）
function bcTransport(room, side, lag = +(params.get('lag') || 0), loss = +(params.get('loss') || 0)) {
  const c = new globalThis.BroadcastChannel('tw5v5-' + room), q = [], T = { onmsg: null, bytes: 0, send(d, sure) { this.bytes += d.byteLength || d.length; if (!sure && Math.random() < loss) return; c.postMessage({ side, d, sure }); }, close() { c.close(); },
    pump() { const now = performance.now(); let k = 0; while (k < q.length) { if (q[k].due <= now) { const m = q.splice(k, 1)[0]; if (T.onmsg) T.onmsg(m.d); } else k++; } } }; let last = 0;
  c.onmessage = e => { const m = e.data; if (m.side === side) return; if (!lag) { if (T.onmsg) T.onmsg(m.d); return; } let due = performance.now() + lag * (0.8 + Math.random() * 0.5); if (m.sure) due = last = Math.max(due, last); q.push({ d: m.d, due }); }; return T;
}

// ---- 房間：用 PeerJS 的公開伺服器配對（只負責介紹手機互相認識，比賽資料直接在手機之間傳） ----
const ROOM = { peer: null, conn: null, tr: null, code: '', side: '', list: [], me: 0 }, ROOMID = 'tw5v5-', netOK = () => /(^|\.)github\.io$|^localhost$|^127\.|^192\.168\./.test(location.hostname) && 'RTCPeerConnection' in window;
const netSay = t => { $('netMsg').textContent = t; }, myName = () => $('netName').value.trim().slice(0, 6), devId = () => { let d = params.get('dev') || store.get('dev', ''); if (!d) store.set('dev', d = Math.random().toString(36).slice(2, 10)); return d; };
function netView(k) { for (const [id, on] of Object.entries({ netPick: k === 'pick', netTeams: k === 'room', netTop: k === 'room', netShare: k === 'room' && ROOM.side === 'host', netGo: k === 'room' && ROOM.side === 'host' })) $(id).hidden = !on; $('net').classList.toggle('room', k === 'room'); $('netClose').textContent = k === 'pick' ? '回主畫面' : '離開房間'; }
function openNet(code) {
  $('net').classList.add('show'); netView('pick'); $('netName').value = store.get('name', ''); if (!netOK()) { $('netPick').hidden = true; netSay('這個畫面不能連線。\n請大家都用瀏覽器開 gajuioredvmn.github.io/basketball-5v5'); return; }
  netSay(code ? `朋友找你打球，房號 ${code}` : '同隊打電腦，或分兩隊對打。最多十個人，空位由電腦補。'); $('netIn').value = code || ''; $('netPick').classList.toggle('join', !!code);
}
function closeRoom() { const P = ROOM.peer; ROOM.peer = ROOM.conn = ROOM.tr = null; ROOM.side = ''; ROOM.list = []; if (P) try { P.destroy(); } catch (e) { } }
const loadPeer = () => window.Peer ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'), v = typeof __VER__ !== 'undefined' && __VER__['peer.js']; s.src = 'assets/peer.js' + (v ? '?v=' + v : ''); s.onload = ok; s.onerror = no; document.head.append(s); });
const peerOpt = () => { const p = params.get('peer'); return p ? { host: p.split(':')[0], port: +p.split(':')[1], path: '/', secure: false, debug: 1, config: { iceServers: [] } } : { debug: 1 }; };
const netErr = e => ({ 'peer-unavailable': '找不到這個房間。確認房號，或請朋友重新開房間。', 'browser-incompatible': '這個瀏覽器不支援連線，請換 Chrome 或 Safari。', network: '連不到配對伺服器，請檢查網路後再試。', 'server-error': '配對伺服器暫時連不上，等一下再試。', 'socket-error': '連不到配對伺服器，請檢查網路後再試。' })[e.type] || '連線失敗（' + (e.type || e.message || e) + '）。\n手機都改用同一個 Wi‑Fi，或其中一支開熱點，再試一次。';
// 一條通道一定送到（按鍵、比分、聲音），另一條掉了就算了（姿勢、搖桿）：網路卡一下時舊姿勢不會排隊擋住新的
function rtcTransport(conn, onGone) {
  const pc = conn.peerConnection, fast = pc.createDataChannel('pose', { negotiated: true, id: 90, ordered: false, maxRetransmits: 0 }); fast.binaryType = 'arraybuffer'; let dead = false;
  const T = { onmsg: null, bytes: 0, send(d, sure) { this.bytes += d.byteLength || d.length; if (!sure && fast.readyState === 'open') { if (fast.bufferedAmount < 40000) fast.send(d); } else if (conn.open) conn.send(d); }, close() { dead = true; setTimeout(() => { try { conn.close(); } catch (e) { } }, 250); } };
  fast.onmessage = e => T.onmsg && T.onmsg(e.data); conn.on('data', d => { if (!T.onmsg) return; T.onmsg(typeof d === 'string' ? d : d instanceof ArrayBuffer ? d : d.buffer ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d); });
  const gone = () => { if (dead) return; dead = true; onGone(); }; conn.on('close', gone); conn.on('error', gone); pc.addEventListener('iceconnectionstatechange', () => { if (['failed', 'closed'].includes(pc.iceConnectionState)) gone(); }); return T;
}
// 兩隊的球衣架：有人的位置寫名字，空的可以點（換到那一隊）
const shirt = (t, x, i, me) => `<button class="shirt${x ? '' : ' empty'}${me ? ' me' : ''}" data-t="${t}" style="--c:${PALETTE[S.colors[t]].ui};--p:${x ? pcss(i) : 'transparent'}"${x ? ' disabled' : ''}><svg viewBox="0 0 48 50" aria-hidden="true"><path d="M15 3 5 9l3 12 5-1v27h22V20l5 1 3-12-10-6c-2 5-5 7-9 7s-7-2-9-7z"/></svg><span></span></button>`;
function roomView() {
  if (!ROOM.side) return; const L = ROOM.list, el = $('netTeams'); $('netCode').textContent = ROOM.code; for (const t of [0, 1]) { const T = L.map((x, i) => ({ x, i })).filter(o => o.x.team === t), box = el.querySelector(`[data-t="${t}"]`); box.querySelector('h3').textContent = TEAM_INFO[t].name; const rack = box.querySelector('div'); rack.innerHTML = Array.from({ length: 5 }, (_, k) => shirt(t, T[k] && T[k].x, T[k] ? T[k].i : 0, T[k] && T[k].i === ROOM.me)).join(''); [...rack.children].forEach((b, k) => { b.querySelector('span').textContent = T[k] ? (T[k].i === ROOM.me ? '你' : T[k].x.name || '朋友' + (T[k].i || '')) : '電腦'; }); }
  const vs = L.some(x => x.team === 1); $('netGo').disabled = L.length < 2 || L.some(x => x.away); $('netGo').textContent = vs ? '開始對打' : '開始比賽'; netSay(ROOM.side === 'host' ? L.length < 2 ? '把房號告訴朋友，或直接傳連結給他。' : vs ? '分兩隊對打，電腦補空位。' : '同一隊打電腦。想對打，請朋友點對面的球衣。' : vs ? '分兩隊對打。等房主開始。' : '點空的球衣可以換隊。等房主開始。');
}
const roomCast = () => { const l = ROOM.list.map(x => ({ name: x.name, team: x.team })); ROOM.list.forEach((x, i) => x.tr && !x.seat && x.tr.send(JSON.stringify({ k: 'room', list: l, i, code: ROOM.code, clubs: S.clubs, col: S.colors }), true)); roomView(); };
async function hostRoom(n = 0) {
  netView('none'); netSay('開房間中……'); initAudio(); store.set('name', myName()); try { await loadPeer(); } catch (e) { netView('pick'); return netSay(netErr({ type: 'network' })); }
  const code = String(1000 + Math.floor(Math.random() * 9000)), P = ROOM.peer = new window.Peer(ROOMID + code, peerOpt()); ROOM.side = 'host'; ROOM.me = 0; ROOM.list = [{ name: myName(), team: 0 }];
  P.on('open', () => { ROOM.code = code; netView('room'); roomView(); });
  P.on('disconnected', () => { if (ROOM.peer === P && !P.destroyed) setTimeout(() => { try { P.reconnect(); } catch (e) { } }, 1500); });   // 跟配對伺服器斷線：重新登記，比賽中也能讓人再加入
  P.on('error', e => { if (ROOM.peer !== P) return; if (e.type === 'unavailable-id' && n < 5) { P.destroy(); return hostRoom(n + 1); } if (linked() || ROOM.list.length > 1) return; closeRoom(); netView('pick'); netSay(netErr(e)); });
  P.on('connection', c => c.on('open', () => { if (ROOM.peer !== P) return; const g = { name: '', team: 0, tr: null }; g.tr = rtcTransport(c, () => { if (g.seat) dropSeat(g.seat, '離線了，改由電腦操作他的球員'); ROOM.list = ROOM.list.filter(x => x !== g); roomCast(); });
    g.tr.onmsg = m => { const o = typeof m === 'string' && JSON.parse(m); if (o.k === 'me' && !ROOM.list.includes(g)) { if (o.v !== linkVersion) return g.tr.send('{"k":"old"}', true); if (ROOM.list.length >= 10) return g.tr.send('{"k":"full"}', true); g.name = String(o.name || '').slice(0, 6); g.dev = o.dev; const was = LINK.host && LINK.back && LINK.back[o.dev]; g.team = was != null && was !== false ? was : roomFor(0) ? 0 : 1; ROOM.list.push(g); buzz(30); if (LINK.host) { (LINK.back || (LINK.back = {}))[g.dev] = g.team; g.seat = addSeat(g); say((g.name || '朋友') + '加入了'); } roomCast(); } else if (o.k === 'team' && !g.seat && roomFor(o.t)) { g.team = o.t ? 1 : 0; roomCast(); } }; }));
}
const roomFor = t => ROOM.list.filter(x => x.team === (t ? 1 : 0)).length < 5;
async function joinRoom(code) {
  if (!/^\d{4}$/.test(code)) return netSay('房號是四個數字。'); netView('none'); netSay('加入中……'); initAudio(); store.set('name', myName()); if (matchMedia('(pointer:coarse)').matches && !isFull()) goFullscreen(false); try { await loadPeer(); } catch (e) { netView('pick'); return netSay(netErr({ type: 'network' })); }
  const P = ROOM.peer = new window.Peer(undefined, peerOpt()); ROOM.side = 'guest'; ROOM.code = code; const fail = e => { if (ROOM.peer !== P || ROOM.conn) return; closeRoom(); netView('pick'); netSay(netErr(e)); }; P.on('error', fail);
  P.on('open', () => { const c = P.connect(ROOMID + code, { reliable: true, serialization: 'raw' }); setTimeout(() => fail({ type: 'timeout' }), 20000); c.on('open', () => { ROOM.conn = c; const back = t => { closeRoom(); netView('pick'); netSay(t); }, T = ROOM.tr = rtcTransport(c, () => LINK.guest ? linkEnd('跟房主斷線了。用同一個房號可以再加入') : back('房主離開了，請他重新開房間。'));
    T.onmsg = m => { const o = typeof m === 'string' && JSON.parse(m); if (o.k === 'hi') { let on = true; const wait = [], ping = () => { if (on) { T.send(JSON.stringify({ k: 'pi', t: performance.now() }), true); setTimeout(ping, 900); } }; ping(); T.onmsg = x => { wait.push(x); if (wait.length > 240) wait.unshift(...wait.splice(0, 120).filter(y => typeof y === 'string')); }; clubsReady(o.clubs).then(() => { on = false; if (ROOM.side !== 'guest') return; $('net').classList.remove('show'); linkGuest(T); guestMsg(m); for (const x of wait) guestMsg(x); }); } else if (o.k === 'room') { ROOM.list = o.list; ROOM.me = o.i; ROOM.code = o.code; netView('room'); clubsReady(o.clubs).then(() => { if (ROOM.side !== 'guest') return; S.colors = o.col; applyTeamColors(); roomView(); }); } else if (o.k === 'full') back('這個房間滿了。'); else if (o.k === 'old') back('遊戲版本不一樣，大家都重新整理網頁再試。'); }; T.send(JSON.stringify({ k: 'me', v: linkVersion, name: myName(), dev: devId() }), true); }); });
}
$('netBtn').addEventListener('click', () => openNet()); $('netHost').addEventListener('click', () => hostRoom()); $('netJoin').addEventListener('click', () => joinRoom($('netIn').value.trim())); for (const id of ['netIn', 'netName']) for (const ev of ['keydown', 'keyup']) $(id).addEventListener(ev, e => { e.stopPropagation(); if (ev === 'keydown' && e.key === 'Enter' && id === 'netIn') joinRoom($('netIn').value.trim()); });
$('netClose').addEventListener('click', () => { const inRoom = !!ROOM.side; closeRoom(); if (inRoom) { openNet(); renderColorOpts(); S.colors = store.get('colors', [0, 1]); } else $('net').classList.remove('show'); });
$('netTeams').addEventListener('click', e => { const b = e.target.closest('.shirt.empty'); if (!b) return; if (ROOM.side === 'guest') { if (ROOM.tr) ROOM.tr.send(JSON.stringify({ k: 'team', t: +b.dataset.t }), true); } else netSay('開房間的人固定在' + TEAM_INFO[0].name + '。想對打，請朋友點' + TEAM_INFO[1].name + '的球衣。'); });
$('netShare').addEventListener('click', async () => { const url = location.origin + location.pathname + '?room=' + ROOM.code + (params.get('peer') ? '&peer=' + params.get('peer') : ''); try { if (navigator.share) await navigator.share({ title: '全場 5v5 籃球', text: '來打籃球，房號 ' + ROOM.code, url }); else { await navigator.clipboard.writeText(url); netSay('連結複製好了，貼給朋友。'); } } catch (e) { } });
$('netGo').addEventListener('click', () => { if (!READY || ROOM.list.length < 2) return; if (matchMedia('(pointer:coarse)').matches && !isFull()) goFullscreen(false); $('net').classList.remove('show'); S.mode = 'game'; renderColorOpts(); whenIn(() => { applyTeamColors(); const L = ROOM.list.filter(x => x.tr); LINK.back = {}; for (const x of L) LINK.back[x.dev] = x.team; linkHost([]); for (const x of L) x.seat = addSeat(x); newGame(); for (const h of humans) seatPick(h); }); });
if (/^\d{4}$/.test(params.get('room') || '')) setTimeout(() => openNet(params.get('room')), 0);
// 太久沒收到對方的資料：先提示，再久就當作斷線
function linkWatch() {
  if (!linked()) return; const now = performance.now(); if (LINK.host) { for (const h of humans.slice()) { const q = now - h.heard; if (q > 9000) { const g = ROOM.list.find(x => x.seat === h); dropSeat(h, '離線了，改由電腦操作他的球員'); if (g) ROOM.list = ROOM.list.filter(x => x !== g); } else if (q > 1500 && !h.slow) { h.slow = true; say((h.name || '朋友') + '的網路有點卡……'); } else if (q < 400) h.slow = false; } return; }
  const q = now - (LINK.heard || (LINK.heard = now)); if (q > 9000) linkEnd('跟房主斷線了。用同一個房號可以再加入'); else if (q > 1500 && !LINK.warned) { LINK.warned = true; say('網路有點卡，等房主的畫面……'); } else if (q < 400) LINK.warned = false;
}


// ================= 主迴圈 =================
// 保險：死球、發球、罰球階段停太久（例如動作被打斷）就清掉動作、重新發球，比賽不會卡死
const WD = { k: '', t: 0 };
function watchdog(dt) {
  const k = S.phase + (S.ib ? S.ib.step : '') + (S.ft ? S.ft.stage + S.ft.k : '') + ball.state; if (k !== WD.k) { WD.k = k; WD.t = 0; return; }
  if (!['dead', 'inbound', 'ft', 'tipoff'].includes(S.phase)) return; WD.t += dt; if (WD.t < 13) return;
  (window.__wd = window.__wd || []).push({ k, ib: S.ib && [S.ib.step, S.ib.t, S.ib.thrower.name, S.ib.thrower.action], pl: players.filter(p => p.action).map(p => [p.name, p.action, p.A.an.act && p.A.an.act.name]) }); console.warn('比賽停住，重新發球', JSON.stringify(window.__wd[window.__wd.length - 1])); WD.t = 0; S.highlight = null; S.afterReplay = false; S.ft = null; S.ib = null; S.rb = null; S.pendingFT = null;
  if (ball.holder) releaseBall(ball.holder, 'dead'); for (const p of players) { if (p.A.an.act) p.A.an.endAct(); p.A.an.pin = null; p.A.an.fall = null; p.A.reach[0] = p.A.reach[1] = null; p.action = null; p.dunk = null; p.queue = null; p.appr = null; p.passTo = null; p.ftSpot = null; p.scripted = null; }
  if (S.next === 'end') return endQuarter(); const team = S.next && S.next.team != null ? S.next.team : S.poss >= 0 ? S.poss : 0; if (!isFinite(ball.pos.x + ball.pos.y + ball.pos.z)) { ball.pos.set(0, BALL_R, 0); ball.vel.set(0, 0, 0); } startInbound({ team, kind: 'side', x: clamp(ball.pos.x, -12, 12), z: -(HZ + 0.45) });
}
function update(dt) {
  readInput(dt);
  sfx.pressure(S,ball);
  if(lobReady && !S.paused){
    if(!inp.lob && !inp.b1Down && !inp.b2Down && !inp.b4Down && inp.mag<.2 && !ctrl.action && !ctrl.queue){
      // The bench streams in after tip-off. Seat the substitutes while the
      // on-court players and shot clock wait for the first input.
      updateBench(dt);
      extras.update(dt,false);
      return clearInp();
    }
    lobReady=false;
    $('lobStart').hidden=true;
    document.body.classList.remove('lobReady');
  }
  if (AUTO && S.phase === 'break') { S.timer -= dt; if (S.timer < -2) { S.timer = 0; continueBreak(); } } if (AUTO && S.phase === 'intro') S.introT = 99; const ph0 = S.phase;

  if (ph0 === 'title') { if(showcase)stepShowcase(dt);else for (const p of players) if (p.A) posed(p, dt, p.facing0 ?? 0); extras.update(dt, false); return clearInp(); }
  pbpTick(dt); if (S.paused) return clearInp();
  if (ph0 === 'live' || ph0 === 'practice') requestClutch(ctrl);
  if (S.goal) {
    S.goal.age += dt;
    if (ph0 !== S.goal.phase || (ph0 !== 'dead' && S.goal.age >= .74)) S.goal = null;
  }
  if (ph0 === 'intro') { updateIntro(dt); updateBench(dt); extras.update(dt, false); return clearInp(); }
  if (ph0 === 'contest3') { updateContest3(dt); return clearInp(); } if (ph0 === 'practice') { updatePractice(dt); return clearInp(); } if (ph0 === 'contestD') { updateDunk(dt); return clearInp(); } if (ph0 === 'replay') { updateReplay(dt); return clearInp(); }
  if (ph0 === 'timeout') { updateBench(dt); updateHuddle(dt); updateReferee(dt); extras.update(dt, true); return clearInp(); }
  S.gameT += dt;
  const swap = () => { if (inp.b4Down && ball.holder?.team !== myTeam() && S.phase !== 'ft' && S.phase !== 'tipoff') { const q = swapTo(); if (q && !(humans.length && isUser(q))) { ctrl = q; buzz(10); } } }; swap(); for (const k of humans) asSeat(k, swap);
  watchdog(dt); if (S.rb && (S.phase === 'dead' || S.phase === 'inbound')) rbTick(dt); else if (S.rb && S.phase !== 'ft') S.rb = null; if (S.phase === 'tipoff') updateTipoff(dt); if (S.phase === 'inbound') updateInbound(dt); if (S.phase === 'ft') updateFT(dt);
  if (S.phase === 'dead') { S.timer -= dt; if (S.timer <= 0 && !players.some(p => p.action === 'hang')) {
    if (S.highlight && !S.afterReplay && startReplay()) { /* 重播中 */ } else { S.afterReplay = false; S.highlight = null;
      const mandatory=mandatoryTimeout(S.next);
      const margin=S.score[0]-S.score[1];
      const advance=S.quarter>=4 && S.clock>=.3 && S.clock<=(margin>0?14:7) &&
        margin>=0 && margin<=5 && S.next?.live && S.next.team===1 && S.timeouts[1]>0;
      if(mandatory>=0)callTimeout(mandatory,true);
      else if(advance && !AUTO && !linked())callTimeout(1);
      else if (!AUTO && !LINK.vs && !S.aiTOused && S.run[0] >= 8 && S.timeouts[1] > 0 && S.next && S.next.team === 1 && !S.next.ft) { S.aiTOused = true; S.run[0] = 0; callTimeout(1); } // 電腦被打出一波攻勢時叫暫停
      else {
        const nx=S.next;
        if(nx==='end')endQuarter();
        else if(nx.ft){
          autoSubs(nx.shooter,nx.n>1 || nx.keep);
          startFT(nx.shooter,nx.n,nx.keep);
        }else{
          // A made field goal is a running baseline throw-in. It does
          // not give either team permission to change the five.
          if(!nx.live)autoSubs();
          startInbound(nx);
        }
      }
    }
  } }
  if ((S.phase === 'dead' || S.phase === 'inbound') && S.runClock && !S.pendingEnd) { S.clock -= dt; if (S.clock <= 0) { S.clock = 0; S.runClock = false; endQuarter(); } }
  if (S.phase === 'live' && S.poss === 1 && S.fc && S.chant && S.shotClock < 18) { S.chantT = (S.chantT || 0) - dt; if (S.chantT <= 0) { S.chantT = 1.5; sfx.chant(); } }
  if (S.phase === 'live') {
    const rolling=!!ball.pass?.untouched;
    if(!rolling)S.runClock=false;
    // A continuation after the whistle and the last free throw have
    // live ball physics, but neither takes time off the game clock.
    const timed=!rolling && !S.pendingFT && ball.shot?.kind!=='ft';
    if(timed || S.runClock)S.clock-=dt;
    if(S.quarter===4 && S.clock<=180 && (S.timeouts[0]>2 || S.timeouts[1]>2))limitTimeouts();
    // A poke isn't possession. Keep the old clock through a scramble
    // until the rim is touched or the defense actually controls it.
    const counting=timed && S.poss>=0 && !ball.rimTouched && !S.pendingEnd;
    if(counting)S.shotClock=Math.max(0,S.shotClock-dt);
    if(S.run[1]>0)S.aiTOused=false;
    if (S.pendingFT && (ball.state !== 'shot' || ball.missed)) { const pf = S.pendingFT; S.pendingFT = null; deadBall({ ft: true, shooter: pf.shooter, n: pf.n }, 0.9); } // 投籃犯規：球沒進就罰球
    if (S.phase === 'live' && S.clock <= 0 && !S.pendingEnd) { S.clock = 0; if (ball.state === 'shot') {
      S.pendingEnd=true;
      if(ball.shot)ball.shot.buzzer=true;
      periodHorn(S,sfx);
      hudT=0;
    } else endQuarter(); } else if (S.phase === 'live' && S.pendingEnd && ball.state !== 'shot') endQuarter();
    // A shot in flight at zero is still entitled to reach the basket.
    if(S.phase==='live' && counting && S.shotClock<=0 && ball.state!=='shot' && S.clock>0)
      violation('24 秒違例');
    checkViolations(dt);
    if(S.clock<0)S.clock=0;
  }
  if (!humans.length && ball.state === 'loose' && ctrl && ctrl.team === 0 && inp.mag < 0.12 && !ctrl.action) { let best = null, bd = 1e9; for (const p of teams[0]) { const d = hyp(p.pos.x - ball.pos.x, p.pos.z - ball.pos.z); if (d < bd) { bd = d; best = p; } } if (best && best !== ctrl && bd + 1.5 < hyp(ctrl.pos.x - ball.pos.x, ctrl.pos.z - ball.pos.z)) ctrl = best; }
  if (S.phase === 'break') updateBreak(dt); if (S.phase !== 'replay' && S.phase !== 'timeout') { updateBook(dt); updateScreens(dt); updatePlayers(dt); updateBench(dt); updateReferee(dt); extras.update(dt, S.phase === 'break'); if (S.phase !== 'break' && S.phase !== 'over') stepBall(dt); }
  if (S.keepAfterFT && S.phase === 'ft' && S.ft && S.ft.keep && S.ft.stage === 'between' && S.ft.t > 1.0 && S.ft.k >= S.ft.n - 1) { const k = S.keepAfterFT; S.keepAfterFT = null; S.ft = null; for (const p of players) p.ftSpot = null; autoSubs(); startInbound({ team: k.team, kind: 'side', x: k.x, z: k.z ?? -(HZ + 0.45), keepClock: true }); } // 罰完技術犯規後由原進攻方邊線發球
  clearInp();
}
// 動態解析度：手機跑不動時逐步降低解析度維持流暢（省電模式鎖 30 fps 時降了沒用，就還原不再動）
const DYN = { t: 0, n: 0, wait: IOS ? 1 : 3, prev: 0, bad: 0, cpu: 0, ease: { rest: 0 }, off: MANUAL || params.has('pr') };
// 省力程度（display.js 的 nextLevel）：0 全部照算、1 三十張時一張只走一步、布料少算一點、2 再關掉地板倒影、陰影用小一號。iPhone 從 1 開始，順了才往上加
const EASE = { lv: params.has('ease') ? +params.get('ease') : IOS ? 1 : 0, fixed: params.has('ease') };
function setEase(lv) { EASE.lv = lv; stage.ease(lv > 1); }
function dynRes(raw) {
  if (DYN.off || S.phase === 'title' || S.paused || document.hidden || raw > 1.5) { DYN.t = DYN.n = DYN.cpu = 0; return; }
  DYN.t += raw; DYN.n++; if (DYN.t < 1.5) return; const fps = DYN.n / DYN.t, cpu = DYN.cpu / DYN.n; DYN.t = DYN.n = DYN.cpu = 0;
  if (!EASE.fixed) { const lv = nextLevel(DYN.ease, EASE.lv, fps, cpu, resK <= .7); if (lv !== EASE.lv) setEase(lv); }
  const next=nextScale(DYN,SET.quality,resK,fps);
  if(next!==resK){resK=next;applyQuality()}
  // 解析度降到底還是不順：陰影和倒影也用小一號
  if(resK<=.6 && fps<44 && SET.quality==='high' && !DYN.light){DYN.light=true;stage.quality('mid')}
}
let last = performance.now(), hudT = 0;
function advance(dt) { if (LINK.guest) return linkGuestStep(dt); LINK.sim = true; try { advanceSim(dt); } finally { LINK.sim = false; } linkHostFrame(dt); }
function advanceSim(dt,n=Math.max(1,Math.ceil(dt/(EASE.lv ? .0345 : .0225)))){
  const step=dt/n,serve=S.ft?.b?.serve;
  for(let i=0;i<n;i++){
    // At 30 fps two physics steps contribute to a single picture.
    // The ball can leave the official's hands during either step.
    if(serve){serve.frame=dt;serve.toFrame=(n-1-i)*step}
    update(step);
  }
}
// 萬一哪裡出了例外：記下來繼續跑；一直出錯就把球員放回正常狀態重新發球，比賽不會卡死
let errN = 0;
function safe(dt) { try { advance(dt); errN = 0; } catch (e) { if (!errN++) console.error(e); if (errN === 40 && S.mode === 'game') rescue(); } }
function rescue() {
  try {
    castReset(); for (const p of players) { if (p.A) { if (p.A.an.act) p.A.an.endAct(); p.A.drop(); p.A.reach[0] = p.A.reach[1] = null; p.A.an.pin = null; p.A.an.ov = null; } p.vel.set(0, 0, 0); p.jy = 0; p.action = null; p.act = null; p.mv = p.sbk = p.queue = p.post = p.oop = p.dunk = p.ftSpot = null; }
    S.replay = S.ft = S.next = S.pendingFT = S.keepAfterFT = null; S.screen = [null, null]; ball.pass = ball.shot = null; ball.holder = null; startInbound({ team: Math.max(0, S.poss || 0), kind: 'side', x: 0, z: -(HZ + 0.45), keepClock: true });
  } catch (e) { console.error(e); }
}
// 網址加 ?fps：左上角顯示這支手機實際跑幾張、每張花多少、畫面縮到多少（只給測試看，平常不出現）
const FPS = params.has('fps') && { el: null, t: 0, n: 0, cpu: 0, max: 0, low: 999, gpu: '' };
function meter(raw, cpu) {
  const m = FPS; if (raw > 0.5) return; if (!m.el) {
    m.el = document.createElement('div'); m.el.style.cssText = 'position:fixed;left:max(8px,env(safe-area-inset-left));top:8px;z-index:9999;font:12px/1.45 ui-monospace,monospace;color:#fff;background:#000a;padding:5px 8px;border-radius:6px;pointer-events:none;white-space:pre'; document.body.append(m.el);
    const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); m.gpu = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).slice(0, 44);
  }
  m.t += raw; m.n++; m.cpu += cpu; m.max = Math.max(m.max, raw * 1000); if (m.t < 2) return;
  const fps = m.n / m.t, c = renderer.domElement; if (S.phase === 'live') m.low = Math.min(m.low, fps);
  m.el.textContent = `${fps.toFixed(0)} 張/秒　比賽中最低 ${m.low > 900 ? '—' : m.low.toFixed(0)}\n運算 ${(m.cpu / m.n).toFixed(1)} 毫秒　最慢一張 ${m.max.toFixed(0)}\n畫面 ${c.width}×${c.height}（${Math.round(resK * 100)}%）　${DYN.light ? '簡化光影' : '完整光影'}　省力 ${EASE.lv}\n${m.gpu}`;
  m.t = m.n = m.cpu = m.max = 0;
}
function frame(now) {
  requestAnimationFrame(frame); if (skipRefresh(now, last)) return; const work = performance.now(); const raw = (now - last) / 1000; let dt = Math.min(0.1, raw);   // 張數掉到 10 張以上都照真實時間走（細分成小步算），不會變成慢動作
  last = now; linkWatch(); dynRes(raw); const steps = AUTO && params.get('speed') ? +params.get('speed') : 1; realDt = dt; if (!MANUAL) dt = cineStep(dt); if (S.slowmo > 0) { S.slowmo -= dt; dt *= 0.4; } S.shake = Math.max(0, (S.shake || 0) - dt * 1.5);
  if (!MANUAL) { if (dt > 0) for (let i = 0; i < steps; i++) safe(dt); if (!NORENDER) render(dt); } hudT -= realDt; if (hudT <= 0) { hudT = 0.08; updateHUD(); }
  const spent = performance.now() - work; DYN.cpu += spent; if (FPS) meter(raw, spent);
}

// ================= 啟動：先載先發十人與場館，其餘在背景載入 =================
const getHair = async n => { HAIRF[n] ||= JSON.parse(new TextDecoder().decode(new Uint8Array(await get('hair_' + n + '.json')))); };
const getTat = async u => { if (TATF[u]) return; const t = new THREE.Texture(await get('tat_' + TATTOO[u] + '.webp', 1)); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; TATF[u] = t; };
const getMan = async n => { const p = [...roster[0], ...roster[1]].find(q => q.model === n), h = p && HAIRDO[p.uid]; const [c] = await Promise.all([loadChar('', n, get), h && getHair(h.style), p && TATTOO[p.uid] && getTat(p.uid)]); CH[n] = c; };
async function boot() {
  const first = [...roster[0].slice(0, 5), ...roster[1].slice(0, 5)].map(p => p.model).concat('rf', ...crew.map(p => p.model).filter(m => m !== 'rf')), rest = [...roster[0].slice(5), ...roster[1].slice(5)].map(p => p.model).concat('ch3', 'ch4', 'co1', 'co2', 'ms').filter(n => !crew.some(p => p.model === n)); // 三位主播先載：一開場就要坐在位子上
  LOAD.total = 3 + first.length + STAGE_FILES.length + HAIR_FILES().length;
  try {
    const st = {}; const [mo] = await Promise.all([get('mo.bin'), ...first.map(getMan), ...STAGE_FILES.map(async f => { st[f] = await get(f, 1); }), ...HAIR_FILES().map(getHair)]);
    db = new MoDB(mo); sets = buildSets(db); stage = buildStage({ scene, renderer, tex: st, quality: SET.quality }); for (const p of [...roster[0], ...roster[1]]) if (CH[p.model]) { attach(p); if (!p.onCourt) p.chair = -1; } for (const r of staff) if (CH[r.model]) attachStaff(r); for (let i = 0; i < 4; i++) for (const p of crew) updateCaster(p, 1 / 30); const env = stage.env; scene.environment = env;
    warmRim(); applyTeamColors(); resize(); titleScene(); READY = true; setEase(EASE.lv); sndLoad().then(() => booth()); inkLoad(); document.body.classList.add('ready');
    if (params.has('lob') && !AUTO) startLobBreak();
    if (AUTO) { S.qlen = +(params.get('q') || 60); S.diff = 1; newGame(); } requestAnimationFrame(t => { last = t; frame(t); });
    let qi = 0; const bring = async () => { while (qi < rest.length) { const n = rest[qi++]; try { await getMan(n); for (const t of [0, 1]) for (const p of roster[t]) if (p.model === n) { attach(p); if (!p.onCourt) p.chair = -1; } for (const s of staff) if (s.model === n) attachStaff(s); if (S.colors[0] !== 0 || S.colors[1] !== 1) applyTeamColors(); } catch (e) { console.warn(e); } if (!params.has('fast')) await new Promise(r => setTimeout(r, 30)); } }; await Promise.all([bring(), bring()]); ALLIN = true; window.__loaded = true;
  } catch (e) { console.error(e); $('ldtxt').textContent = '載入失敗，請檢查網路後重新整理（' + (e.message || e) + '）'; }
}
window.__g = { PID, palmGap, lobPlan, passWorth, passOdds, startCut, cutWorth, rimFront, mateChance, drivePressure, laneClear, canFeed, booth, pbpReset, utterSeq, voiceIO: voice, LV, PB, factsOf, regionOf, VTXT, VVAR, SP, SCW, scoutReset, scoutRead, scMem, lateGame, foulNow, rimWall, sfx, linkPose, LINK, linkHost, linkGuest, linkEnd, linkGuestStep, linkHostFrame, addSeat, dropSeat, bcTransport, advance,  resetPossession, BOOK, cutStep, humans, asSeat, ctrl2: () => ctrl, responseCards, performResponse, rally, portraitSight, Net, ftShoot, biteCheck, fallDown, updateFallen, setCtrl: p => { ctrl = p; }, oopSpot, deadBall, outOfBounds, HX, HZ, pushOut, depth, crew, desk, TORSO_, LEGS_, CIN, cineStep, cineQueue, cineShot, get INKER() { return INKER; }, cineFrame(dt = 1 / 60) { realDt = dt; let d = cineStep(dt); if (S.slowmo > 0) { S.slowmo -= d; d *= 0.4; } S.shake = Math.max(0, (S.shake || 0) - d * 1.5); if (d > 0 && !LINK.guest) update(d); render(d); return [CIN.st, d]; }, stageStep, BLQ, BLG, blPair, blDo, bodyLang, langEvent, stepActor, gesture, playFull, CU, closeup, EX, updateFaces, faceEvent, VO, CA, lobPass, oopPlan, sigCeleb, celebHands, initAudio, THREE, ballMesh, spinBall, bounceKey, replayPoint, scene, camera, renderer, S, ball, roster, staff, refs, side: { amb, seq, coaches, dancers }, inp, CAM, get stage() { return stage; }, get extras() { return extras; }, get db() { return db; }, get sets() { return sets; }, get players() { return players; }, get teams() { return teams; }, get ctrl() { return ctrl; }, set ctrl(p) { ctrl = p; }, newGame, startThree, startDunk, startPractice, startShot, doMove, doPass, giveBall, callTimeout, startFT, runDunk, setPos, startReplay, titleScene, updateCamera, guardOf, basketX, aiTarget, exitSolo, swapTo, /* 測試用：window.SUB＝每 1/60 秒拆成幾格來算（2＝120 Hz、3＝180 Hz 的手機；'j'＝每格長短不一），用來檢查動作在高更新率螢幕上有沒有壞 */ tick(n, dt = 1 / 60) { const m = window.SUB; for (let i = 0; i < n; i++) { if (m === 'j') { const a = dt * (0.3 + 0.4 * Math.random()); update(a); update(dt - a); } else if (m > 1) advanceSim(dt,m); else update(dt); } }, step(n, dt = 1 / 60) { this.tick(n, dt); realDt = n * dt; render(dt); }, render(dt = 1 / 60) { render(dt); }, CLOTH, CLUBS, useClubs, CLUBSW, camStep(dt = 1 / 60) { realDt = dt; updateCamera(dt); camera.updateMatrixWorld(); }, drawBall(dt = 1 / 60) { ballShape(dt); ballMesh.position.copy(ball.pos); ballMatrix(); return ballMesh.matrix.elements; }, hud: updateHUD };
boot();
