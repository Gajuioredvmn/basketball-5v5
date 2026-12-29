// 每個人的招式包：會哪些招、多愛用、哪一招是他的招牌。只影響電腦怎麼選招，玩家按什麼就做什麼。
// 運球：xover 換手、dbl 連續換手、cross 胯下、behind 背後、spin 轉身、hesi 猶豫步、stepback 後撤步
// 低位：hook 小勾射、turn 翻身後仰、shake 夢幻轉身、drop 轉身強攻
// 終結：euro 歐洲步、float 拋投、clutch 空中拉桿、rev 反手、fade 後仰、pull 急停跳投、pump 投籃假動作
// rate：被貼住時多常做運球招式（長人少、控球多）
const B = (rate, s) => ({ rate, ...Object.fromEntries(s.split(' ').map(x => x.split(':')).map(([k, v]) => [k, +v])) });
const BASE = {
  handle: B(1.25, 'xover:1 dbl:1.1 cross:1.3 behind:1.3 spin:.7 hesi:1.2 stepback:.8 hook:.2 turn:1 shake:.4 drop:.3 euro:1 float:1 clutch:1 rev:1 fade:.7 pull:1 pump:.8'),
  shooter: B(.95, 'xover:.9 dbl:.6 cross:.8 behind:.5 spin:.3 hesi:1.2 stepback:1.7 hook:.2 turn:1 shake:.4 drop:.3 euro:.7 float:1 clutch:.7 rev:.8 fade:1.3 pull:1.5 pump:1.4'),
  speed: B(1.25, 'xover:1.5 dbl:1.3 cross:1.1 behind:.9 spin:.7 hesi:1.4 stepback:.4 hook:.2 turn:.8 shake:.4 drop:.4 euro:1.2 float:1.2 clutch:1.1 rev:1.2 fade:.4 pull:.8 pump:.6'),
  stopper: B(.7, 'xover:1.2 dbl:.3 cross:.7 behind:.3 spin:.8 hesi:.9 stepback:.4 hook:.4 turn:1 shake:.4 drop:.8 euro:.8 float:.6 clutch:.8 rev:.8 fade:.6 pull:1.1 pump:1.1'),
  all: B(1, 'xover:1 dbl:.8 cross:1 behind:.8 spin:1 hesi:1 stepback:1 hook:.5 turn:1 shake:.7 drop:.7 euro:1 float:1 clutch:1 rev:1 fade:1 pull:1 pump:1'),
  slasher: B(1.1, 'xover:1.2 dbl:.6 cross:.8 behind:.7 spin:1.5 hesi:1.4 stepback:.3 hook:.2 turn:.7 shake:.7 drop:1 euro:1.5 float:.7 clutch:1.4 rev:1.2 fade:.5 pull:.6 pump:.8'),
  star: B(1.35, 'xover:1.1 dbl:1 cross:1.1 behind:1 spin:1.1 hesi:1.2 stepback:1.6 hook:.3 turn:1.2 shake:.8 drop:.6 euro:1.2 float:1.2 clutch:1.3 rev:1.1 fade:1.5 pull:1.4 pump:1.1'),
  board: B(.35, 'xover:1 dbl:0 cross:.15 behind:0 spin:1.2 hesi:.5 stepback:0 hook:1 turn:.5 shake:.6 drop:1.4 euro:.3 float:.3 clutch:.5 rev:.8 fade:.4 pull:.4 pump:1'),
  rim: B(.25, 'xover:1 dbl:0 cross:.05 behind:0 spin:1.1 hesi:.4 stepback:0 hook:1.3 turn:.4 shake:.4 drop:1.2 euro:.2 float:.2 clutch:.4 rev:.7 fade:.3 pull:.2 pump:.9'),
  post: B(.4, 'xover:.9 dbl:0 cross:.1 behind:0 spin:1.6 hesi:.4 stepback:.1 hook:1.2 turn:1.3 shake:1.3 drop:1 euro:.3 float:.3 clutch:.5 rev:.9 fade:.9 pull:.3 pump:1.2'),
  stretch: B(.55, 'xover:1 dbl:.1 cross:.3 behind:.1 spin:.7 hesi:1.2 stepback:.9 hook:.6 turn:1.4 shake:.6 drop:.5 euro:.5 float:.6 clutch:.6 rev:.8 fade:1.3 pull:1.3 pump:1.6'),
};
export const MOVE_NAME = { xover: '變向換手', dbl: '連續換手', cross: '胯下運球', behind: '背後運球', spin: '轉身過人', hesi: '猶豫步', stepback: '後撤步', hook: '小勾射', turn: '翻身後仰', shake: '夢幻轉身', drop: '轉身強攻', euro: '歐洲步', float: '拋投', clutch: '空中拉桿', rev: '反手上籃', fade: '後仰跳投', pull: '急停跳投', pump: '投籃假動作' };
// 招牌招式：同一隊十個人都不一樣，照位置和個性分
export const GO = {
  3: 'cross', 11: 'stepback', 7: 'spin', 23: 'drop', 34: 'hook', 0: 'dbl', 8: 'pull', 15: 'euro', 20: 'pump', 42: 'turn',
  101: 'xover', 105: 'pump', 109: 'euro', 121: 'pull', 133: 'drop', 102: 'behind', 110: 'float', 114: 'spin', 125: 'hook', 150: 'turn',
  204: 'hesi', 230: 'stepback', 206: 'clutch', 212: 'pump', 255: 'hook', 213: 'dbl', 217: 'float', 224: 'spin', 231: 'drop', 244: 'shake',
  302: 'pull', 322: 'stepback', 316: 'euro', 332: 'hook', 345: 'drop', 301: 'behind', 319: 'cross', 327: 'clutch', 335: 'fade', 352: 'turn',
  412: 'hesi', 477: 'stepback', 433: 'euro', 440: 'fade', 499: 'drop', 403: 'dbl', 428: 'float', 421: 'spin', 441: 'hook', 466: 'shake',
  505: 'xover', 511: 'float', 525: 'clutch', 544: 'drop', 588: 'hook', 507: 'hesi', 520: 'behind', 529: 'pull', 536: 'pump', 554: 'turn',
};
export function bagOf(arch, uid) { const b = { ...BASE[arch] }, g = GO[uid]; if (g) { b[g] = Math.max(1.6, b[g] * 1.5) + 1.2; b.go = g; } return b; }
