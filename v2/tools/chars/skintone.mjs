// node tools/chars/skintone.mjs [素材資料夾] [袖口曲線檔] [輸出檔]：每位球員袖口內側皮膚的顏色（sRGB 0~255），寫到 src/skintone.json。
// 遊戲裡腋下、袖口下半圈要補膚色時用它（chars.js 的 uTone）。原本是在貼圖上找一個上臂靠手肘的頂點、取模糊過的顏色，
// 戴袖套的球員（王浩宇的黑袖套、徐紹安的白袖套）會取到袖套的顏色，肩膀到上臂就多出一塊黑的、白的。
// 取法：袖口曲線內側 0.5～4.5 公分、遮罩標為皮膚的頂點，在底色貼圖上取 3×3 像素平均；只留像皮膚的顏色（紅＞綠＞藍、不灰、不暗），取中位數。
// 曲線用 src/sleeves.json（要先跑 sleeves.mjs）。不給參數＝讀儲存庫根目錄的 assets/ 和 src/sleeves.json、寫回 src/skintone.json。
// 球員的貼圖或模型重做之後，sleeves.mjs 跑完接著跑這支。
import { MeshoptDecoder as D } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const [dir, curveFile, out] = process.argv.slice(2);
const assets = dir ? path.resolve(dir) : path.join(here, '../../../assets');
const curves = JSON.parse(fs.readFileSync(curveFile ? path.resolve(curveFile) : path.join(here, '../../src/sleeves.json'), 'utf8'));
const tones = {};
await D.ready;
for (const name of Object.keys(curves).sort()) {
  // The added clubs ship their own calibration and only a pro_ mesh.
  // Their packed surface has no legacy mask to sample here.
  const model=path.join(assets,name+'.bin');
  if(!fs.existsSync(model) && fs.existsSync(path.join(assets,'pro_'+name+'.bin')))continue;
  const pack = fs.readFileSync(model);
  const len = [0, 1, 2, 3].map(i => pack.readUInt32LE(4 + i * 4)), b = pack.subarray(20, 20 + len[0]);
  const hl = b.readUInt32LE(0), m = JSON.parse(b.subarray(4, 4 + hl));
  const decode = (key, stride) => {
    const buf = new Uint8Array(m.n * stride), [off, size] = m.secs[key];
    D.decodeVertexBuffer(buf, m.n, stride, b.subarray(4 + hl + off, 4 + hl + off + size));
    return buf.buffer;
  };
  const pos = new Int16Array(decode('pos', 8)), uv = new Uint16Array(decode('uv', 4));
  const image = async (from, size) => sharp(pack.subarray(from, from + size)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const base = await image(20 + len[0], len[1]), mask = await image(20 + len[0] + len[1] + len[2], len[3]);
  const k = m.H / 1.9, curve = curves[name], rgb = [[], [], []];
  for (let i = 0; i < m.n; i++) {
    const x = pos[i*4] / 14000, y = pos[i*4+1] / 14000, z = pos[i*4+2] / 14000, side = x > 0 ? 1 : -1, j = m.jp[x > 0 ? 7 : 11];
    const down = (j[1] - y) / k;
    if (down < -.05 || down > .30 || Math.abs(x) < .06*k) continue;
    // 和 chars.js 的 fitKit 同一條式子
    const dy = y - j[1] + .04*k, dz = z - j[2], u = (Math.atan2(dz, dy)/Math.PI + 1)*24 + 47.5, c = Math.floor(u);
    const r = .001*k * (curve[c%48] + (curve[(c+1)%48] - curve[c%48]) * (u - c));
    const sd = Math.hypot(dy, dz) - .8*(x - j[0])*side - r;
    if (sd > -.005*k || sd < -.045*k) continue;
    const mu = Math.min(mask.info.width - 1, Math.floor(uv[i*2] * mask.info.width / 65536)), mv = Math.min(mask.info.height - 1, Math.floor(uv[i*2+1] * mask.info.height / 65536));
    if (mask.data[3*(mv*mask.info.width + mu)] > 40) continue; // 遮罩的紅色＝布料
    const W = base.info.width, H = base.info.height, bu = Math.floor(uv[i*2] * W / 65536), bv = Math.floor(uv[i*2+1] * H / 65536), px = [0, 0, 0];
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const p = 3 * (Math.min(H - 1, Math.max(0, bv + oy)) * W + Math.min(W - 1, Math.max(0, bu + ox)));
      for (let ch = 0; ch < 3; ch++) px[ch] += base.data[p + ch] / 9;
    }
    if (!(px[0] > px[1] && px[1] > px[2] && px[0] - px[2] > 20 && px[0] > 60)) continue; // 袖套、護臂、陰影裡的髒色不算
    for (let ch = 0; ch < 3; ch++) rgb[ch].push(px[ch]);
  }
  if (rgb[0].length < 30) { console.log(name, '樣本太少，沿用貼圖取樣', rgb[0].length); continue; }
  tones[name] = rgb.map(list => Math.round(list.sort((p, q) => p - q)[list.length >> 1]));
  console.log(name, tones[name].join(','), '樣本', rgb[0].length);
}
// Only update the legacy roster in the game's combined table.
// An explicit output is still a standalone extract.
const target = out ? path.resolve(out) : path.join(here, '../../src/skintone.json');
if(!out && fs.existsSync(target)){
  const existing=JSON.parse(fs.readFileSync(target,'utf8'));
  for(const [id,value] of Object.entries(existing))
    if(!/^[pqck]\d$/.test(id)) tones[id]=value;
}
fs.writeFileSync(target, JSON.stringify(tones) + (out ? '\n' : ''));
