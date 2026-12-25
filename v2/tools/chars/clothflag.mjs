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
  // 三個頂點同一類的三角形，畫面上整片會直接當成那一類（不看貼圖）。如果貼圖在這片三角形裡面其實有另一類（領口、袖口的邊界從中間穿過），
  // 就把三個頂點標成「邊界」（布料 100、皮膚 30），畫面上改看貼圖；不然邊界會被切成直直的一塊（後領口上方多一塊球衣顏色、滾邊缺一角）。兩種精細度的三角形都要查
  const bd = new Uint8Array(m.n); let nb = 0, nt = 0;
  for (const [k, cnt] of [['i0', m.t0], ['i1', m.t1]]) {
    if (!m.secs[k] || !cnt) continue; const t = new Uint8Array(cnt * 4); D.decodeIndexBuffer(t, cnt, 4, sec(k)); const I = new Uint32Array(t.buffer);
    for (let f = 0; f < cnt; f += 3) {
      const a = I[f], b = I[f+1], c = I[f+2], r = out[a*4+3]; if (out[b*4+3] !== r || out[c*4+3] !== r) continue;
      const ux = [uv[a*2] / 65535 * S, uv[b*2] / 65535 * S, uv[c*2] / 65535 * S], uy = [uv[a*2+1] / 65535 * S, uv[b*2+1] / 65535 * S, uv[c*2+1] / 65535 * S];
      const L = Math.max(Math.hypot(ux[0] - ux[1], uy[0] - uy[1]), Math.hypot(ux[1] - ux[2], uy[1] - uy[2]), Math.hypot(ux[2] - ux[0], uy[2] - uy[0])), ns = Math.min(40, Math.max(3, Math.ceil(L / 1.2)));
      let bad = 0, tot = 0;
      for (let i = 0; i <= ns; i++) for (let j = 0; j <= ns - i; j++) { const l1 = i / ns, l2 = j / ns, l0 = 1 - l1 - l2, x = Math.min(S - 1, Math.max(0, Math.floor(ux[0] * l0 + ux[1] * l1 + ux[2] * l2))), y = Math.min(S - 1, Math.max(0, Math.floor(uy[0] * l0 + uy[1] * l1 + uy[2] * l2))), v = M[y*S+x]; tot++; if (r ? v < 118 : v > 137) bad++; }
      if (bad >= Math.max(2, tot * .03)) { nt++; for (const v of [a, b, c]) if (!bd[v]) { bd[v] = 1; nb++; } }
    }
  }
  for (let i = 0; i < m.n; i++) if (bd[i]) out[i*4+3] = out[i*4+3] ? 100 : 30;   // 邊界頂點仍然記得自己是布料（100）還是皮膚（30）：算蒙皮權重時照原本的類別，只有畫面上改看貼圖
  // 腋下補面頂點離袖口曲線的距離（collar.py 算好放在 SD 資料夾的 .sd 檔）：存進頂點位置沒用到的第 4 個數
  // 新格式（vsd.py）：每個頂點 3 個位元組＝距離（0＝不在袖口範圍）、手臂權重（0~63）、作主（0/1），一起塞進同一個數：第 0~7 位元距離、第 8~13 位元手臂權重（遊戲沒用到，載入時會自己重算）、第 14 位元作主
  const sdf = process.env.SD && fs.existsSync(`${process.env.SD}/${n}.sd`) ? fs.readFileSync(`${process.env.SD}/${n}.sd`) : null; let nsd = 0, nau = 0; if (sdf && sdf.length !== m.n * 3) { console.log(n, 'SD 資料夾裡的 .sd 不是 vsd.py 的格式（要每個頂點 3 個位元組）；collar.py 自己寫的舊格式不能用，先跑 vsd.py'); process.exit(1); } if (sdf && sdf.length === m.n * 3) for (let i = 0; i < m.n; i++) { pos[i*4+3] = sdf[i*3] | (Math.min(63, sdf[i*3+1]) << 8) | (sdf[i*3+2] ? 1 << 14 : 0); if (sdf[i*3]) nsd++; if (sdf[i*3+2]) nau++; }
  const parts = [], secs = {}; let off = 0; for (const k of Object.keys(m.secs)) { const d = k === 'nor' ? Buffer.from(E.encodeVertexBuffer(out, m.n, 4)) : k === 'pos' && sdf && sdf.length === m.n * 3 ? Buffer.from(E.encodeVertexBuffer(new Uint8Array(pos.buffer), m.n, 8)) : Buffer.from(sec(k)); secs[k] = [off, d.length]; parts.push(d); off += d.length; const p = (4 - off % 4) % 4; if (p) { parts.push(Buffer.alloc(p)); off += p; } }
  const sdj = process.env.SD && fs.existsSync(`${process.env.SD}/${n}.sdj`) ? JSON.parse(fs.readFileSync(`${process.env.SD}/${n}.sdj`, 'utf8')) : null; if (sdj) for (const k of ['ask', 'acl', 'arf']) if (sdj[k]) m[k] = sdj[k]; else delete m[k];   // 袖口內側的膚色、袖口外圈球衣的底色、兩者的粗糙度（vsd.py）
  m.secs = secs; m.cl = 1; const js = Buffer.from(JSON.stringify(m)), p = (4 - js.length % 4) % 4, h = Buffer.alloc(4); h.writeUInt32LE(js.length + p); fs.writeFileSync(f, Buffer.concat([h, js, Buffer.alloc(p, 32), ...parts])); console.log(n, '頂點', m.n, '布料', cl, '更正', ch, '邊界三角形', nt, '邊界頂點', nb, '有距離值的頂點', nsd, '作主', nau, 'KB', (fs.statSync(f).size / 1024 | 0));
}
