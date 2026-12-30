// node tools/chars/sleeves.mjs [素材資料夾] [輸出檔]：從已打包的遮罩還原 collar.py 的袖口曲線（每 7.5 度一點，單位為標準身高下的毫米）
// 不給參數＝讀儲存庫根目錄的 assets/、寫回 src/sleeves.json。球員的遮罩貼圖或模型重做之後要重跑。
import { MeshoptDecoder as D } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const [dir, out] = process.argv.slice(2);
const assets = dir ? pathToFileURL(path.resolve(dir) + path.sep) : new URL('../../../assets/', import.meta.url), curves = {};
await D.ready;
for (const file of fs.readdirSync(assets).filter(n => /^[pqck]\d\.bin$/.test(n))) {
  const pack = fs.readFileSync(new URL(file, assets)), b = pack.subarray(20), hl = b.readUInt32LE(0), m = JSON.parse(b.subarray(4, 4 + hl));
  const decode = (key, stride) => {
    const buf = new Uint8Array(m.n * stride), [off, size] = m.secs[key];
    D.decodeVertexBuffer(buf, m.n, stride, b.subarray(4 + hl + off, 4 + hl + off + size));
    return buf.buffer;
  };
  const pos = new Int16Array(decode('pos', 8)), uv = new Uint16Array(decode('uv', 4));
  const { data, info: { width, height } } = await sharp(pack.subarray(-pack.readUInt32LE(16))).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const bins = Array.from({ length: 48 }, () => []), k = m.H / 1.9;
  for (let i = 0; i < m.n; i++) {
    const x = pos[i*4] / 14000, j = m.jp[x > 0 ? 7 : 11], y = pos[i*4+1] / 14000 - j[1] + .04*k, z = pos[i*4+2] / 14000 - j[2];
    const r = Math.hypot(y, z) - .8 * (Math.abs(x) - Math.abs(j[0]));
    if (Math.abs(x) < .10*k || Math.abs(y) > .2*k || r > .25*k) continue;
    const u = Math.floor(uv[i*2] * width / 65536), v = Math.floor(uv[i*2+1] * height / 65536);
    const patch = pos[i*4+3], d = patch || data[3*(v*width+u)];
    if (d <= 40 || d >= 215 || patch === 98) continue; // 手臂內側強制標記的皮膚
    bins[Math.floor((Math.atan2(z, y)/Math.PI + 1)*24) % 48].push((r - .1*(d/255 - .5)) / k);
  }
  const raw = bins.map(t => t.sort((a,b) => a-b)[t.length >> 1]);
  curves[file.split('.')[0]] = raw.map((_, i) => {
    let sum = 0, w = 0;
    for (let j = -2; j <= 2; j++) {
      const d = raw[(i+j+48)%48];
      if (d) { sum += d * (3 - Math.abs(j)); w += 3 - Math.abs(j); }
    }
    if (!w) throw Error(file + ' 缺少袖口資料');
    return Math.round(1000 * sum / w);
  });
}
// Only update the legacy roster in the game's combined table.
// An explicit output is still a standalone extract.
const target = out ? path.resolve(out) : new URL('../../src/sleeves.json', import.meta.url);
if(!out && fs.existsSync(target)){
  const existing=JSON.parse(fs.readFileSync(target,'utf8'));
  for(const [id,value] of Object.entries(existing))
    if(!/^[pqck]\d$/.test(id)) curves[id]=value;
}
fs.writeFileSync(target, JSON.stringify(curves) + (out ? '\n' : ''));
