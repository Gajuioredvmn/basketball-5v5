// 把每個角色的模型與三張貼圖包成一個檔（raw/ → assets/），手機連線數少、載入快
// 檔頭：'PK01'、四段長度（模型、底色、法線、材質），後面依序接內容
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const D = path.dirname(fileURLToPath(import.meta.url)) + '/', R = D + 'raw/', A = fs.existsSync(D + 'assets') ? D + 'assets/' : D + '../assets/'; let n = 0, tot = 0;
for (const f of fs.readdirSync(R).filter(f => f.endsWith('.bin'))) { const k = f.slice(0, -4), parts = [f, k + '_b.webp', k + '_n.webp', k + '_m.webp'].map(x => fs.readFileSync(R + x)), h = Buffer.alloc(20); h.write('PK01', 0); parts.forEach((p, i) => h.writeUInt32LE(p.length, 4 + i * 4)); const o = Buffer.concat([h, ...parts]); fs.writeFileSync(A + k + '.bin', o); n++; tot += o.length; }
console.log('角色檔', n, (tot / 1048576).toFixed(2) + ' MB');
