import { MeshoptEncoder as E } from 'meshoptimizer'; import fs from 'fs'; import zlib from 'zlib'; await E.ready;
const [, , d, out] = process.argv; const m = JSON.parse(fs.readFileSync(d + '/meta.json')); const rd = f => new Uint8Array(fs.readFileSync(`${d}/b/${f}.bin`));
const ST = { pos: 8, nor: 4, uv: 4, jnt: 4, wgt: 4 };
// 先依頂點快取最佳化順序
let i0 = new Uint32Array(rd('i0').buffer.slice(0)), i1 = new Uint32Array(rd('i1').buffer.slice(0));
const [remap, uniq] = E.reorderMesh(i0, true, true); // i0 會被就地改寫
const i1r = i1.map(v => remap[v]); i1 = new Uint32Array(i1r); E.reorderMesh; const parts = [], secs = {}; let off = 0;
const add = (k, b) => { secs[k] = [off, b.length]; parts.push(Buffer.from(b)); off += b.length; const pad = (4 - off % 4) % 4; if (pad) { parts.push(Buffer.alloc(pad)); off += pad; } };
for (const k in ST) { const src = rd(k), st = ST[k], dst = new Uint8Array(src.length); for (let v = 0; v < m.n; v++) dst.set(src.subarray(v * st, v * st + st), remap[v] * st); add(k, E.encodeVertexBuffer(dst, m.n, st)); }
add('i0', E.encodeIndexBuffer(new Uint8Array(i0.buffer), i0.length, 4)); add('i1', E.encodeIndexBuffer(new Uint8Array(i1.buffer), i1.length, 4));
m.secs = secs; const js = Buffer.from(JSON.stringify(m)); const pad = (4 - js.length % 4) % 4; const head = Buffer.alloc(4); head.writeUInt32LE(js.length + pad);
const all = Buffer.concat([head, js, Buffer.alloc(pad, 32), ...parts]); fs.writeFileSync(out, all); console.log('bin', all.length, 'deflate', zlib.deflateRawSync(all, { level: 9 }).length);
