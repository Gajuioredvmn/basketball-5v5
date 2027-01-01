import {fmtClock, possessionClock, periodHorn, arenaPlay, possessionCue} from './arena-clock.js';
import {timing,meterRange,planShot,curveScoop,hoopImpact,through,newFlight,SHOT_STEP,shotFinish,protectedAttempt,perchedBall} from './shot-flight.js';
import { followBinding } from './court-fit.js';
import {trunkDepth,kitGap,uniformStep,withdrawArm,spaceRebounds} from './court-contact.js';
import {courtRatio,nextScale,nextLevel,skipRefresh} from './display.js';
import {absorbContact,braceLeg,settleCuffs,separateSteps} from './body-motion.js';
import {celebration, nextCelebration, trademark, signAt, POSE_COUNT} from './expression-motion.js';
import * as THREE from 'three';
import { Net } from './net.js';
import { kitOf } from './kit.js';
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
import {liveExpression,setCourtRead,courtFaceVisible,screenFocus,freeThrowExpression} from './court-face.js';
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
