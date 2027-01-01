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
  star: { name: '王牌', m: { three: 1.11, shoot: 1.11, handle: 1.12, spd: 1.03, jmp: 1.06, ft: 1.06, slash: 1 } },
  stretch: { name: '空間大個', m: { three: 1.5, shoot: 1.06, ft: 1.06, reb: 0.9, blk: 0.88 } },
};
// 角色模型、姓名、球衣上的英文姓、背號、特長
export const ROSTER = [
  [['p1', '陳冠廷', 'CHEN', 3, 'handle'], ['p3', '林子恆', 'LIN', 11, 'shooter'], ['p5', '黃柏勳', 'HUANG', 7, 'slasher'], ['p7', '張育誠', 'CHANG', 23, 'board'], ['c1', '吳承翰', 'WU', 34, 'rim'],
   ['q1', '蔡宗佑', 'TSAI', 0, 'speed'], ['q3', '許家豪', 'HSU', 8, 'stopper'], ['q5', '鄭凱文', 'CHENG', 15, 'all'], ['q7', '謝東霖', 'HSIEH', 20, 'stretch'], ['k1', '高士傑', 'KAO', 42, 'post']],
  [['p2', '李俊逸', 'LEE', 1, 'speed'], ['p4', '王浩宇', 'WANG', 5, 'stopper'], ['p6', '劉志遠', 'LIU', 9, 'slasher'], ['p8', '楊振邦', 'YANG', 21, 'stretch'], ['c2', '趙鎮雄', 'CHAO', 33, 'post'],
   ['q2', '周彥廷', 'CHOU', 2, 'handle'], ['q4', '徐紹安', 'SHU', 10, 'shooter'], ['q6', '孫立群', 'SUN', 14, 'all'], ['q8', '馬維中', 'MA', 25, 'board'], ['k2', '胡天佑', 'HU', 50, 'rim']],
];
// 球隊：名冊、招牌特色、打法。tempo＝多快出手（小＝快）、three＝愛投三分的程度、move＝球和人跑動多少、press＝壓迫、glass＝衝進攻籃板、rim＝守籃下
// 球員的固定編號 uid＝球隊×100＋背號：招牌動作、表情、語音都用它，不管這隊今天是主場還是客場
ROSTER.push([['h1', '彭子翔', 'PENG', 4, 'handle'], ['h2', '范凱傑', 'FAN', 30, 'shooter'], ['h3', '曾宥廷', 'TSENG', 6, 'all'], ['h4', '羅世勳', 'LO', 12, 'stretch'], ['h5', '鍾國維', 'CHUNG', 55, 'rim'],
   ['h6', '邱品睿', 'CHIU', 13, 'speed'], ['h7', '葉承恩', 'YEH', 17, 'shooter'], ['h8', '詹育銘', 'CHAN', 24, 'slasher'], ['h9', '溫柏翰', 'WEN', 31, 'board'], ['h10', '賴俊豪', 'LAI', 44, 'post']]);
ROSTER.push([['j1', '廖晉宇', 'LIAO', 2, 'stopper'], ['j2', '洪啟倫', 'HUNG', 22, 'shooter'], ['j3', '郭冠霆', 'KUO', 16, 'stopper'], ['j4', '江孟哲', 'CHIANG', 32, 'board'], ['j5', '石磊', 'SHIH', 45, 'rim'],
   ['j6', '游尚恩', 'YU', 1, 'speed'], ['j7', '蘇靖堯', 'SU', 19, 'handle'], ['j8', '沈英傑', 'SHEN', 27, 'stopper'], ['j9', '呂文斌', 'LU', 35, 'stretch'], ['j10', '朱大為', 'CHU', 52, 'post']]);
ROSTER.push([['n1', '顏廷軒', 'YEN', 12, 'handle'], ['n2', '蕭亦辰', 'HSIAO', 77, 'star'], ['n3', '方奕凱', 'FANG', 33, 'shooter'], ['n4', '董耀文', 'TUNG', 40, 'stretch'], ['n5', '潘岳霖', 'PAN', 99, 'rim'],
   ['n6', '柯旻佑', 'KO', 3, 'speed'], ['n7', '魏廣仁', 'WEI', 28, 'shooter'], ['n8', '宋元浩', 'SUNG', 21, 'slasher'], ['n9', '翁嘉澤', 'WENG', 41, 'board'], ['n10', '杜萬全', 'TU', 66, 'post']]);
ROSTER.push([['y1', '田浩恩', 'TIEN', 5, 'handle'], ['y2', '白振宇', 'PAI', 11, 'shooter'], ['y3', '傅立洋', 'FU', 25, 'slasher'], ['y4', '全志毅', 'CHUAN', 44, 'board'], ['y5', '古大山', 'KU', 88, 'rim'],
   ['y6', '鄧力行', 'TENG', 7, 'speed'], ['y7', '康樂', 'KANG', 20, 'handle'], ['y8', '韓海生', 'HAN', 29, 'stopper'], ['y9', '卓達勇', 'CHO', 36, 'board'], ['y10', '孔鐵男', 'KUNG', 54, 'post']]);
export const CLUBS = [
  { name: '台北', city: 'TAIPEI', color: 0, feat: '攻守平衡', note: '每一項都不差，沒有弱點', style: { tempo: 1, three: 1, move: 1, press: 0, glass: 1, rim: 1.1 }, ai: { line: .25, paint: .3 } },
  { name: '高雄', city: 'KAOHSIUNG', color: 1, feat: '速度與力量', note: '搶到就跑，陣地戰打低位', style: { tempo: .94, three: .94, move: 1, press: .05, glass: 1.1, rim: 1 }, ai: { line: -0.15, paint: 0, run: 1.8, big: 1, glass: .4, fam: [.16, .32, .95] } },
  { name: '新竹', city: 'HSINCHU', color: 7, feat: '風城快打', note: '球不黏手，外線狂投，籃下較弱', style: { tempo: .8, three: 1.22, move: 1.3, press: .12, glass: .8, rim: .92 }, ai: { tempo: .5, three: 4.6, move: 1.5, pass: .13, paint: -1, cover: 'switch', fam: [.52, .66, .68] } },
  { name: '台中', city: 'TAICHUNG', color: 4, feat: '鐵壁防守', note: '籃下難攻、抄截多，很難得分', style: { tempo: 1.16, three: .88, move: .95, press: .45, glass: 1.15, rim: 1.2 }, ai: { tempo: 1.16, line: 1.15, paint: 1.25, press: .14, zone: .5, cold: .03 } },
  { name: '台南', city: 'TAINAN', color: 5, feat: '王牌單打', note: '球給蕭亦辰，其他人拉開', style: { tempo: 1.02, three: 1, move: .9, press: 0, glass: .95, rim: 1 }, ai: { star: 477, cold: .02, fam: [.42, .86, .92] } },
  { name: '花蓮', city: 'HUALIEN', color: 2, feat: '籃板長城', note: '最高的一隊，沒進就搶回來', style: { tempo: 1.05, three: .85, move: 1, press: 0, glass: 1.4, rim: 1.15 }, ai: { tempo: 1.05, glass: 1, cover: 'drop', big: 1, paint: .1, cold: .045, fam: [.48, .8, .92] } },
];
export const HEIGHT = { p1: 1.83, p2: 1.85, p3: 1.90, p4: 1.92, p5: 1.98, p6: 1.96, p7: 2.03, p8: 2.05, c1: 2.11, c2: 2.13, q1: 1.80, q2: 1.88, q3: 1.93, q4: 1.91, q5: 1.99, q6: 1.97, q7: 2.04, q8: 2.06, k1: 2.10, k2: 2.14,
  h1: 1.83, h2: 1.88, h3: 1.96, h4: 2.04, h5: 2.12, h6: 1.78, h7: 1.90, h8: 1.97, h9: 2.06, h10: 2.09,
  j1: 1.86, j2: 1.91, j3: 1.98, j4: 2.07, j5: 2.15, j6: 1.79, j7: 1.89, j8: 1.97, j9: 2.05, j10: 2.11,
  n1: 1.87, n2: 1.93, n3: 1.95, n4: 2.06, n5: 2.14, n6: 1.77, n7: 1.90, n8: 1.99, n9: 2.07, n10: 2.09,
  y1: 1.88, y2: 1.92, y3: 2.00, y4: 2.10, y5: 2.18, y6: 1.82, y7: 1.90, y8: 1.98, y9: 2.08, y10: 2.13 };
// 髮片（光頭素體＋接上去的頭髮）：髮型檔 assets/hair_*.json、髮根和髮尾的顏色、漸層從哪裡開始
export const HAIRDO = {
  204: { style: 'h1', base: 0x17110e, tip: 0x2b1d15 }, 230: { style: 'h2', base: 0x120e0d, tip: 0x1f1714 }, 206: { style: 'h3', base: 0x1a120d, tip: 0x4a2f1e }, 212: { style: 'h4', base: 0x15100e, tip: 0x1c1512, spec: .6 }, 255: { style: 'h5', base: 0x14100f, tip: 0x261b16 },
  213: { style: 'h6', base: 0x24170f, tip: 0x5b3a22 }, 217: { style: 'h7', base: 0x19120f, tip: 0x33231a }, 224: { style: 'h8', base: 0x2b3340, tip: 0xa9b8c9, root: .10, end: .85 }, 231: { style: 'h9', base: 0x1b1817, tip: 0x3a3532 }, 244: { style: 'h10', base: 0x1a120d, tip: 0xd9a441, root: .45, end: .95 },
  302: { style: 'j1', base: 0x14100e, tip: 0x241a15 }, 322: { style: 'j2', base: 0x120e0c, tip: 0x1c1512 }, 316: { style: 'j3', base: 0x100d0c, tip: 0x1d1613 }, 345: { style: 'j5', base: 0x15110f, tip: 0x2a1f19 },
  301: { style: 'j6', base: 0x3a1a0c, tip: 0xc8551f, root: .15, end: .8 }, 319: { style: 'j7', base: 0x1d1613, tip: 0x4a3a30 }, 327: { style: 'j8', base: 0x15100d, tip: 0x5a3a20, root: .5, end: 1 }, 335: { style: 'j9', base: 0x1a1412, tip: 0x33261f }, 352: { style: 'j10', base: 0x8f8468, tip: 0xe9dfc0, root: .1, end: .7 },
  412: { style: 'n1', base: 0x15110f, tip: 0x2a201a }, 477: { style: 'n2', base: 0x1c1112, tip: 0x7a2430, root: .35, end: 1 }, 433: { style: 'n3', base: 0x15100e, tip: 0x2c1f18 }, 440: { style: 'n4', base: 0x100d0c, tip: 0x1c1613 }, 403: { style: 'n6', base: 0x1f1826, tip: 0x8a5cc9, root: .25, end: .9 }, 428: { style: 'n7', base: 0x16120f, tip: 0x28201a }, 441: { style: 'n9', base: 0x100e0d, tip: 0x201a17, spec: 1.3 }, 466: { style: 'n10', base: 0x0f0d0c, tip: 0x1a1513, spec: 1.5 },
  505: { style: 'y1', base: 0x1a120d, tip: 0x3d281a }, 511: { style: 'y2', base: 0x2f241c, tip: 0x6b5643, root: .2, end: 1 }, 525: { style: 'y3', base: 0x0f0d0c, tip: 0x1d1714 }, 544: { style: 'y4', base: 0x1d1510, tip: 0x35281d }, 588: { style: 'y5', base: 0x271a12, tip: 0x5a3d28 }, 507: { style: 'y6', base: 0x18120e, tip: 0x4a3222 }, 520: { style: 'y7', base: 0x2e2017, tip: 0x9a7349, root: .15, end: 1 }, 529: { style: 'y8', base: 0x2e2319, tip: 0xa5855a, root: .2, end: .95 }, 536: { style: 'y9', base: 0x331f14, tip: 0x8a4a24, root: .1, end: 1 }, 554: { style: 'y10', base: 0x2b2b2d, tip: 0x7c7d80, root: .0, end: .8 },
};
// 刺青（照個性）：范凱傑整隻左手的風雲和鶴、鍾國維左上臂一圈山和月亮、詹育銘左前臂閃電右前臂火焰、賴俊豪右上臂一碗飯
export const TATTOO = { 230: 'h2', 255: 'h5', 224: 'h8', 244: 'h10', 316: 'j3', 319: 'j7', 327: 'j8', 352: 'j10', 477: 'n2', 499: 'n5', 403: 'n6', 441: 'n9', 525: 'y3', 520: 'y7', 529: 'y8', 554: 'y10' };
// 平常的嗜好（賽前介紹會出現）
export const HOBBY = { 3: '下圍棋', 11: '魔術', 7: '街舞', 23: '健身', 34: '釣魚', 0: '蒐集球鞋', 8: '木工', 15: '唱歌', 20: '看推理小說', 42: '逛夜市', 101: '電玩', 105: '跑山路', 109: '飆風帆船', 121: '煮咖啡', 133: '摔角', 102: '滑板', 110: '彈吉他', 114: '養貓', 125: '畫漫畫', 150: '種蘭花',
  204: '放風箏', 230: '畫刺青圖', 206: '爬山', 212: '煮麵', 255: '看星星', 213: '扯鈴', 217: '拍底片', 224: '騎越野車', 231: '帶女兒學游泳', 244: '吃便當',
  302: '解數獨', 322: '打鼓', 316: '打拳擊', 332: '種多肉植物', 345: '刻印章', 301: '溜直排輪', 319: '泡茶', 327: '衝浪', 335: '看棒球', 352: '養柴犬',
  412: '做模型', 477: '寫歌', 433: '說相聲', 440: '寫書法', 499: '養金魚', 403: '玩桌遊', 428: '讀歷史', 421: '跑馬拉松', 441: '修老車', 466: '煮牛肉湯',
  505: '划獨木舟', 511: '睡午覺', 525: '攀岩', 544: '做麵包', 588: '摺紙', 507: '跳繩', 520: '彈烏克麗麗', 529: '開船', 536: '種西瓜', 554: '劈柴' };
export const uidOf = p => p.uid;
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
