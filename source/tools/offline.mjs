// 先 npm run build，再用 node tools/offline.mjs 檔名.html 打包離線版。
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const output = process.argv[2], review=process.argv.includes('--review');
const studio=review ? read('source/tools/athletes/team.html') : '';
const commands=review ? read('source/tools/athletes/drills.js')+'\n'+read('source/tools/athletes/team.js') : '';
if (!output || !output.endsWith('.html') || path.resolve(output) === path.join(root, 'index.html')) {
  throw Error('請另指定輸出檔名，例如 basketball.html');
}
const assets = {};
for (const name of fs.readdirSync(path.join(root, 'assets'))) {
  assets['assets/' + name] = fs.readFileSync(path.join(root, 'assets', name)).toString('base64');
}
const html = read('index.html').replace('<title>全場 5v5 籃球</title>',review ? '<title>全場 5v5｜動作室</title>' : '<title>全場 5v5 籃球</title>').replace(/<link rel="(?:manifest|apple-touch-icon|icon)"[^>]+>/g, '');
const code = read('game.js').replace(/<\/script/gi, '<\\/script');
const credits = read('THIRD_PARTY.md').replace(/<\/script/gi, '<\\/script');
const tag = /<script src="game\.js[^"]*"><\/script>/;
if (!tag.test(html)) throw Error('請先執行 npm run build');
fs.writeFileSync(output, html.replace(tag, () => `${studio}<script type="text/plain" id="credits">${credits}</script>
<script>
(() => {
  const files = ${JSON.stringify(assets)};
  const fetch = async input => {
    const key = String(input).split('?')[0], data = files[key];
    if (!data) return new Response(null, {status:404});
    const bytes = atob(data), out = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) out[i] = bytes.charCodeAt(i);
    return new Response(out);
  };
  ${code}
})();
${commands}
</script>`));
