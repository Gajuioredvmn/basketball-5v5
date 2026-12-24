// 減面：保留貼圖接縫、骨架權重；臉和手放大計算誤差，保留更多細節
import { MeshoptSimplifier as S, MeshoptEncoder as E } from 'meshoptimizer'; import fs from 'fs';
await S.ready; await E.ready; const dir = process.argv[2], m = JSON.parse(fs.readFileSync(dir + '/s.json')); const rd = (f, T) => { const b = fs.readFileSync(`${dir}/${f}.bin`); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const pos = rd('spos', Float32Array), att = rd('satt', Float32Array), idx = rd('sidx', Uint32Array), K = m.k, w = m.w; const out = {};
// 鎖住的頂點（腋下切口和補上去的腋窩皮）：精細版不准合併，不然又會變回幾個大三角形
const lock = fs.existsSync(dir + '/slock.bin') ? rd('slock', Uint8Array) : null, anyLock = lock && lock.some(x => x);
let cur = idx; for (const [name, tris] of m.lods) { const [r, err] = S.simplifyWithAttributes(cur, pos, 3, att, K, w, name === 'l0' && anyLock ? lock : null, tris * 3, 1.0, name === 'l1' ? ['Permissive'] : []); fs.writeFileSync(`${dir}/${name}.bin`, Buffer.from(new Uint32Array(r).buffer)); out[name] = [r.length / 3, err]; cur = r; }
console.log(JSON.stringify(out));
