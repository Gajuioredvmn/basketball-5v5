// 打包：把 src/parts/*.js 依檔名順序接成一支主程式，連同 three.js 打成 game.js
//   node build.mjs              → dist/（開發用，assets 用連結）
//   node build.mjs .. --release → 輸出到儲存庫根目錄（壓縮、加版本號避免瀏覽器快取到舊檔、加到主畫面的設定）
//   node build.mjs out --artifact → 給 Claude 成品頁用（壓縮、不含圖示設定）
import fs from 'fs'; import path from 'path'; import { createHash } from 'crypto'; import { fileURLToPath } from 'url'; import { build } from 'esbuild';
const D = path.dirname(fileURLToPath(import.meta.url)) + '/', P = D + 'src/parts/', args = process.argv.slice(2), rel = args.includes('--release'), art = args.includes('--artifact'), min = rel || art || args.includes('--min'), O = path.resolve(D, args.find(a => !a.startsWith('--')) || 'dist') + '/';
const A = fs.existsSync(D + 'assets') ? D + 'assets/' : D + '../assets/', hash = b => createHash('md5').update(b).digest('hex').slice(0, 8);
fs.writeFileSync(D + 'src/main.js', fs.readdirSync(P).filter(f => f.endsWith('.js')).sort().map(f => fs.readFileSync(P + f, 'utf8')).join('\n')); fs.mkdirSync(O, { recursive: true });
const ver = rel ? Object.fromEntries(fs.readdirSync(A).sort().map(f => [f, hash(fs.readFileSync(A + f))])) : {};
await build({ entryPoints: [D + 'src/main.js'], bundle: true, format: 'iife', minify: min, outfile: O + 'game.js', target: 'es2020', legalComments: 'none', logLevel: 'warning', define: { __VER__: JSON.stringify(ver) } });
let html = fs.readFileSync(D + 'src/index.html', 'utf8');
if (rel) html = html.replace('src="game.js"', `src="game.js?v=${hash(fs.readFileSync(O + 'game.js'))}"`).replace('</title>', '</title>\n<link rel="manifest" href="manifest.webmanifest">\n<link rel="apple-touch-icon" href="icon-192.png">\n<link rel="icon" href="icon-192.png">');
fs.writeFileSync(O + 'index.html', html);
// Use the same cache-busted game and athlete assets for the online inspector.
if (!art) {
  const read = file => fs.readFileSync(D + 'tools/athletes/' + file, 'utf8');
  const scripts = read('drills.js') + '\n' + read('team.js');
  const room = html.replace('<title>全場 5v5 籃球</title>', '<title>全場 5v5｜動作室</title>')
    .replace(/<script src="game\.js[^"]*"><\/script>/, tag =>
      read('team.html') + tag + '<script>\n' + scripts.replace(/<\/script/gi, '<\\/script') + '\n</script>');
  if (!room.includes('id="filmroom"')) throw new Error('Missing film room entry point');
  fs.writeFileSync(O + 'studio.html', room);
}
if (!rel) { try { fs.rmSync(O + 'assets', { recursive: true, force: true }); } catch (e) {} fs.symlinkSync(A, O + 'assets'); }
console.log('ok', (fs.statSync(O + 'game.js').size / 1024 | 0) + ' KB');
