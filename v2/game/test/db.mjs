import fs from 'fs'; import { MoDB } from '../src/mocap.js';
const b = fs.readFileSync(new URL('../assets/mo.bin', import.meta.url)); let t = performance.now(); const db = new MoDB(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); console.log('load ms', (performance.now() - t).toFixed(0), 'N', db.N);
const list = []; for (const c of db.clips) if (c.t === 'F') for (let i = c.s; i < c.e - 8; i++) { list.push([i, false]); list.push([i, true]); } list.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
t = performance.now(); const S = db.makeSet(list, [1, 1.5, .75, 1, 1, 0, 0, 0]); console.log('set ms', (performance.now() - t).toFixed(0), S.n);
const q = new Float32Array(31); let bad = 0; t = performance.now(); for (let k = 0; k < 300; k++) { const r = (Math.random() * S.n) | 0; for (let d = 0; d < 31; d++) q[d] = S.F[r*31+d] + (Math.random() - .5) * .6; const [i] = db.search(S, q); if (i !== r) bad++; } console.log('search ms', ((performance.now() - t) / 300).toFixed(3), 'mismatch', bad);
