// 把主程式各段接起來，打包成單一檔案
import fs from 'fs'; import { execSync } from 'child_process'; import { build } from 'esbuild';
const D = '/home/claude/work/game/', P = D + 'src/parts/', out = process.argv[2] || 'dist', min = process.argv.includes('--min');
const src = fs.readdirSync(P).filter(f => f.endsWith('.js')).sort().map(f => fs.readFileSync(P + f, 'utf8')).join('\n'); fs.writeFileSync(D + 'src/main.js', src); fs.mkdirSync(D + out, { recursive: true });
await build({ entryPoints: [D + 'src/main.js'], bundle: true, format: 'iife', minify: min, outfile: D + out + '/game.js', target: 'es2020', legalComments: 'none', logLevel: 'warning' });
const html = fs.readFileSync(D + 'src/index.html', 'utf8'); fs.writeFileSync(D + out + '/index.html', html); try { fs.rmSync(D + out + '/assets', { recursive: true, force: true }); } catch (e) {} fs.symlinkSync(D + 'assets', D + out + '/assets'); console.log('ok', (fs.statSync(D + out + '/game.js').size / 1024 | 0) + ' KB');
