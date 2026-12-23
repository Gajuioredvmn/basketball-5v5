// 每個頂點標上「是不是球衣布料」（存在法線的第 4 個位元組），畫面上貼圖縮小時接縫就不會露出白點
// node clothflag.mjs 遮罩資料夾 raw資料夾 名稱…
import { MeshoptEncoder as E, MeshoptDecoder as D } from 'meshoptimizer'; import fs from 'fs'; await E.ready; await D.ready;
const [, , MD, R, ...names] = process.argv;
for (const n of names) {
  const f = `${R}/${n}.bin`, b = fs.readFileSync(f), hl = b.readUInt32LE(0), m = JSON.parse(b.subarray(4, 4 + hl).toString()), sec = k => new Uint8Array(b.subarray(4 + hl + m.secs[k][0], 4 + hl + m.secs[k][0] + m.secs[k][1])), dv = (k, st) => { const t = new Uint8Array(m.n * st); D.decodeVertexBuffer(t, m.n, st, sec(k)); return t; };
  const pos = new Int16Array(dv('pos', 8).buffer), nor = dv('nor', 4), uv = new Uint16Array(dv('uv', 4).buffer), M = fs.readFileSync(`${MD}/${n}.raw`), S = Math.sqrt(M.length) | 0;
  const at = i => { const x = Math.min(S - 1, Math.max(0, Math.floor(uv[i*2] / 65535 * S))), y = Math.min(S - 1, Math.max(0, Math.floor(uv[i*2+1] / 65535 * S))); let s = 0, c = 0; for (let a = -1; a < 2; a++) for (let q = -1; q < 2; q++) { const X = x + a, Y = y + q; if (X < 0 || Y < 0 || X >= S || Y >= S) continue; s += M[Y*S+X]; c++; } return s / c / 255; };
  const raw = new Float32Array(m.n); for (let i = 0; i < m.n; i++) raw[i] = at(i);
  // 附近 2.6 公分內、朝向差不多的頂點投票，去掉接縫上取錯的
  const G = new Map(), q = 14000 * .026, key = (x, y, z) => x * 73856093 ^ y * 19349663 ^ z * 83492791; for (let i = 0; i < m.n; i++) { const k = key(Math.floor(pos[i*4] / q), Math.floor(pos[i*4+1] / q), Math.floor(pos[i*4+2] / q)); (G.get(k) || G.set(k, []).get(k)).push(i); }
  const s8 = v => v > 127 ? v - 256 : v; let ch = 0, cl = 0; const out = new Uint8Array(nor); for (let i = 0; i < m.n; i++) { const X = Math.floor(pos[i*4] / q), Y = Math.floor(pos[i*4+1] / q), Z = Math.floor(pos[i*4+2] / q); let s = 0, w = 0; for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) for (let d = -1; d < 2; d++) for (const j of G.get(key(X + a, Y + c, Z + d)) || []) { const e = Math.hypot(pos[i*4] - pos[j*4], pos[i*4+1] - pos[j*4+1], pos[i*4+2] - pos[j*4+2]); if (e > q) continue; const dt = (s8(nor[i*4]) * s8(nor[j*4]) + s8(nor[i*4+1]) * s8(nor[j*4+1]) + s8(nor[i*4+2]) * s8(nor[j*4+2])) / 16129; if (dt < .3) continue; const g = 1 - e / q * .7; s += raw[j] * g; w += g; }
    const v = s / w, r = v > .6 ? 1 : v < .4 ? 0 : raw[i] > .5 ? 1 : 0; if ((raw[i] > .5 ? 1 : 0) !== r) ch++; cl += r; out[i*4+3] = r ? 127 : 0; }
  const parts = [], secs = {}; let off = 0; for (const k of Object.keys(m.secs)) { const d = k === 'nor' ? Buffer.from(E.encodeVertexBuffer(out, m.n, 4)) : Buffer.from(sec(k)); secs[k] = [off, d.length]; parts.push(d); off += d.length; const p = (4 - off % 4) % 4; if (p) { parts.push(Buffer.alloc(p)); off += p; } }
  m.secs = secs; m.cl = 1; const js = Buffer.from(JSON.stringify(m)), p = (4 - js.length % 4) % 4, h = Buffer.alloc(4); h.writeUInt32LE(js.length + p); fs.writeFileSync(f, Buffer.concat([h, js, Buffer.alloc(p, 32), ...parts])); console.log(n, '頂點', m.n, '布料', cl, '更正', ch, 'KB', (fs.statSync(f).size / 1024 | 0));
}
