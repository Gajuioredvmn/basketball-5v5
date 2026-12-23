# 慢網路開場：板凳、教練、啦啦隊晚到，馬上按開始，看有沒有人憑空出現   latestart.py out.jpg [每個檔延遲秒=1.2]
import sys, asyncio, os, io; sys.path[:0] = ['/home/claude/work/view']; from lib import *
from PIL import Image
async def main():
    out = sys.argv[1]; DL = float(sys.argv[2]) if len(sys.argv) > 2 else 1.2; ims = []
    for port in range(8300, 8340):
        try: serve(port); break
        except OSError: pass
    async with async_playwright() as pw:
        b = await browser(pw); pg = await b.new_page(viewport=dict(width=844, height=390)); pg.on('pageerror', lambda e: print('PAGEERR', str(e)[:300])); n = [0]
        async def slow(r):
            u = r.request.url.split('/')[-1].split('?')[0]
            if u.endswith('.bin') and u[0] in 'pqckm' and u not in ('mo.bin',): n[0] += 1; await asyncio.sleep(DL)
            await r.continue_()
        await pg.route('**/assets/*', slow); await pg.goto(f'http://127.0.0.1:{port}/work/game/dist/index.html?manual&pr=1&botinput&q=180&vo'); await pg.wait_for_function('document.body.classList.contains("ready")', timeout=120000)
        print('可以按開始時：主播', await pg.evaluate('__g.crew.map(p=>[p.v,!!p.A,!!p.dressed])'), '到齊', await pg.evaluate('!!window.__loaded')); await pg.evaluate('document.getElementById("start")?document.getElementById("start").click():document.querySelector("#title button.go,#title .play,#go").click()'); await asyncio.sleep(.4)
        print('等待畫面', await pg.evaluate('document.getElementById("wait").className'), await pg.evaluate('__g.S.phase')); ims.append(Image.open(io.BytesIO(await pg.screenshot(type='jpeg'))).convert('RGB'))
        for i in range(200):
            if await pg.evaluate('__g.S.phase') == 'intro': break
            await asyncio.sleep(.3)
        print('進場', await pg.evaluate('[__g.S.phase,!!window.__loaded,document.getElementById("wait").className]')); seen = None
        for i in range(17):
            r = await pg.evaluate('()=>{const g=__g;for(let i=0;i<30;i++){g.tick(1);if(i%6===0)g.render(6/60);}g.render(1/60);return [g.S.boothOn||false,[...g.roster[0],...g.roster[1],...g.staff].filter(p=>p.A&&p.A.body.group.visible&&!p.hidden).length];}'); ims.append(Image.open(io.BytesIO(await pg.screenshot(type='jpeg'))).convert('RGB')); print(i, r)
        await b.close()
    grid(ims, 4, out, 84)
asyncio.run(main())
