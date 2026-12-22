// 球員名單、能力、球衣號碼貼圖
import * as THREE from 'three';
import { clamp } from './skel.js';
export const ATTR = [
  { spd: 1.07, shoot: 1.04, three: 1.08, ft: 1.06, def: 1.0, blk: 0.6, reb: 0.75, handle: 1.2, canDunk: false },
  { spd: 1.05, shoot: 1.07, three: 1.1, ft: 1.08, def: 1.0, blk: 0.7, reb: 0.85, handle: 1.08, canDunk: false },
  { spd: 1.01, shoot: 1.0, three: 0.98, ft: 1.0, def: 1.05, blk: 0.9, reb: 0.95, handle: 1.0, canDunk: true },
  { spd: 0.96, shoot: 0.96, three: 0.84, ft: 0.92, def: 1.0, blk: 1.1, reb: 1.12, handle: 0.9, canDunk: true },
  { spd: 0.92, shoot: 0.9, three: 0.55, ft: 0.82, def: 1.05, blk: 1.35, reb: 1.25, handle: 0.82, canDunk: true },
];
export const ARCH = {
  handle: { name: '控球大師', m: { handle: 1.22, pass: 1.25, spd: 1.03, three: 0.96 } },
  shooter: { name: '神射手', m: { three: 1.2, shoot: 1.1, ft: 1.1, def: 0.9, handle: 0.94 } },
  speed: { name: '飆速', m: { spd: 1.1, handle: 1.06, jmp: 1.04, three: 0.9, shoot: 0.96 } },
  stopper: { name: '防守尖兵', m: { def: 1.28, spd: 1.03, three: 0.9, shoot: 0.94, handle: 0.94 } },
  all: { name: '全能', m: { spd: 1.03, shoot: 1.04, three: 1.04, def: 1.04, reb: 1.05, handle: 1.04, pass: 1.05 } },
  slasher: { name: '灌籃高手', m: { jmp: 1.12, spd: 1.04, three: 0.82, shoot: 0.95, slash: 1 } },
  board: { name: '籃板悍將', m: { reb: 1.28, blk: 1.1, shoot: 0.92, three: 0.85, spd: 0.97 } },
  rim: { name: '護框', m: { blk: 1.32, reb: 1.1, def: 1.06, spd: 0.94, ft: 0.85, three: 0.75 } },
  post: { name: '低位', m: { postA: 1.35, shoot: 1.02, reb: 1.05, three: 0.7, spd: 0.96 } },
  stretch: { name: '空間大個', m: { three: 1.5, shoot: 1.06, ft: 1.06, reb: 0.9, blk: 0.88 } },
};
// 角色模型、姓名、球衣上的英文姓、背號、特長
export const ROSTER = [
  [['p1', '陳冠廷', 'CHEN', 3, 'handle'], ['p3', '林子恆', 'LIN', 11, 'shooter'], ['p5', '黃柏勳', 'HUANG', 7, 'slasher'], ['p7', '張育誠', 'CHANG', 23, 'board'], ['c1', '吳承翰', 'WU', 34, 'rim'],
   ['q1', '蔡宗佑', 'TSAI', 0, 'speed'], ['q3', '許家豪', 'HSU', 8, 'stopper'], ['q5', '鄭凱文', 'CHENG', 15, 'all'], ['q7', '謝東霖', 'HSIEH', 20, 'stretch'], ['k1', '高士傑', 'KAO', 42, 'post']],
  [['p2', '李俊逸', 'LEE', 1, 'speed'], ['p4', '王浩宇', 'WANG', 5, 'stopper'], ['p6', '劉志遠', 'LIU', 9, 'slasher'], ['p8', '楊振邦', 'YANG', 21, 'stretch'], ['c2', '趙鎮雄', 'CHAO', 33, 'post'],
   ['q2', '周彥廷', 'CHOU', 2, 'handle'], ['q4', '徐紹安', 'SHU', 10, 'shooter'], ['q6', '孫立群', 'SUN', 14, 'all'], ['q8', '馬維中', 'MA', 25, 'board'], ['k2', '胡天佑', 'HU', 50, 'rim']],
];
export const CITY = ['TAIPEI', 'KAOHSIUNG'];
export const RATE = { three: [0.4, 1.4], shoot: [0.8, 1.2], spd: [0.85, 1.2], handle: [0.7, 1.45], def: [0.9, 1.35], reb: [0.65, 1.6], blk: [0.5, 1.8], jmp: [0.95, 1.15], postA: [0.9, 1.4] };
export const RATE_NAME = { three: '三分', shoot: '中投', spd: '速度', handle: '運球', def: '防守', reb: '籃板', blk: '火鍋', jmp: '彈跳', postA: '背打' };
export const rating = (p, k) => Math.round(clamp(40 + (p[k] - RATE[k][0]) / (RATE[k][1] - RATE[k][0]) * 59, 40, 99));
export const topRatings = p => Object.keys(RATE).sort((a, b) => rating(p, b) - rating(p, a)).slice(0, 2).map(k => `${RATE_NAME[k]} ${rating(p, k)}`).join('　');
// 球衣號碼：左半正面（城市＋號碼）、右半背面（姓＋號碼），背景透明
export function numberTexture(old, city, name, num, colr, edge) {
  const W = 1024, H = 512, c = old ? old.image : Object.assign(document.createElement('canvas'), { width: W / 2, height: H / 2 }), g = c.getContext('2d'); g.setTransform(.5, 0, 0, .5, 0, 0); g.clearRect(0, 0, W, H); g.fillStyle = colr; g.globalAlpha = .004; g.fillRect(0, 0, W, H); g.globalAlpha = 1; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
  const F = '"Avenir Next Condensed","sans-serif-condensed","Roboto Condensed","Arial Narrow","Helvetica Neue",Impact,"Arial Black",Arial,sans-serif', T = (t, x, y, size, maxW, lw, sp = 0) => { g.font = `900 ${size}px ${F}`; if ('letterSpacing' in g) g.letterSpacing = sp + 'px'; const w = g.measureText(t).width, k = Math.min(1, maxW / w); g.save(); g.translate(x, y); g.scale(k, 1); if (lw) { g.strokeStyle = edge; g.lineWidth = lw; g.strokeText(t, 0, 0); } g.fillStyle = colr; g.fillText(t, 0, 0); g.restore(); };
  T(city, 256, 150, 92, 330, 6, 4); T(String(num), 256, 372, 230, 260, 12); T(name, 768, 112, 84, 330, 5, 6); T(String(num), 768, 420, 330, 330, 14);
  if (old) { old.needsUpdate = true; return old; } const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
