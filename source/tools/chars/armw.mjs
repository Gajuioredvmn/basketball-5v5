// 每個頂點「屬於手臂的程度」：直接用遊戲載入時重算肩膀權重的同一支函式（它會從前臂往上淹到腋下，分出手臂、身體、腋窩），
// 比原始模型的權重可靠（原始權重在腋下是糊在一起的）。輸出 <名稱>.w（float32，0＝身體、0.5＝腋窩、1＝手臂）   node armw.mjs raw資料夾 輸出資料夾 名稱…
import { MeshoptDecoder as D } from 'meshoptimizer'; import fs from 'fs'; await D.ready; const [, , R, O, ...names] = process.argv;
import { _reskin } from '/home/claude/work/game/src/chars.js';
for (const n of names) { const b = fs.readFileSync(`${R}/${n}.bin`), hl = b.readUInt32LE(0), m = JSON.parse(b.subarray(4, 4 + hl).toString()), sec = k => new Uint8Array(b.subarray(4 + hl + m.secs[k][0], 4 + hl + m.secs[k][0] + m.secs[k][1])), dv = (k, st) => { const t = new Uint8Array(m.n * st); D.decodeVertexBuffer(t, m.n, st, sec(k)); return t; };
  const pos = new Int16Array(dv('pos', 8).buffer), nor = new Int8Array(dv('nor', 4).buffer), J = dv('jnt', 4), W = dv('wgt', 4), t = new Uint8Array(m.t0 * 4); D.decodeIndexBuffer(t, m.t0, 4, sec('i0')); const P = new Float32Array(m.n * 3); for (let i = 0; i < m.n; i++) for (let j = 0; j < 3; j++) P[i*3+j] = pos[i*4+j] / 14000;
  const q8 = new Uint8Array(m.n * 4); _reskin(J, W, P, new Float32Array(m.jp.flat()), m.n, new Uint32Array(t.buffer), m.H / 1.9, m.cl ? nor : null, null, q8);
  const out = new Float32Array(m.n); let arm = 0, mid = 0; for (let i = 0; i < m.n; i++) { out[i] = q8[i*4+3] / 255; if (out[i] > .5) arm++; else if (out[i] > .02) mid++; }
  fs.writeFileSync(`${O}/${n}.w`, Buffer.from(out.buffer)); const pit = new Float32Array(m.n); for (let i = 0; i < m.n; i++) pit[i] = q8[i*4+1] / 255; fs.writeFileSync(`${O}/${n}.pit`, Buffer.from(pit.buffer)); console.log(n, '頂點', m.n, '手臂', arm, '腋窩過渡', mid); }
