import sys, asyncio, json; sys.path[:0] = ['/home/claude/work/view']; from lib import *
from PIL import ImageDraw
async def main(names, out, cols=12, size=(150, 210), ch='p3'):
    serve(8127)
    async with async_playwright() as p:
        b = await browser(p); pg = await b.new_page(); pg.on('pageerror', lambda e: print('ERR', e)); await pg.goto('http://127.0.0.1:8127/work/game/test/t2.html'); await pg.evaluate(f'T.size({size[0]},{size[1]})'); await pg.evaluate('T.init()'); await pg.evaluate(f'T.add("{ch}",0x1d4fd8,0xffffff)'); ims = []
        for n in names:
            L = await pg.evaluate(f'(()=>{{const c=T.db.by["{n}"];const A=T.ch["{ch}"].A;A.an.place(0,0,0);A.an.play("{n}",{{}});return c.l}})()'); dt = L / 30 / cols
            for i in range(cols):
                await pg.evaluate(f'(()=>{{for(let i=0;i<{max(1, round(dt * 60 / 2))};i++)T.ch["{ch}"].A.update(1/30)}})()'); im = img(await pg.evaluate(f'T.shot("{ch}",.5,5.2,1.3,26,.85,true)'))
                if i == 0: ImageDraw.Draw(im).text((4, 4), f'{n} {L/30:.1f}s', fill='yellow')
                ims.append(im)
        await b.close(); grid(ims, cols, out)
a = sys.argv; asyncio.run(main(a[3:], a[1], ch=a[2]))
