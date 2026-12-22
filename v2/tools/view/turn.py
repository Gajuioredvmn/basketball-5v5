import sys, asyncio; sys.path.insert(0, '/home/claude/work/view'); from lib import *
async def main(url, out):
    serve(); 
    async with async_playwright() as p:
        b = await browser(p); pg = await b.new_page(viewport={'width': 600, 'height': 900})
        pg.on('console', lambda m: print('C', m.text[:200]) if m.type == 'error' else None)
        await pg.goto('http://127.0.0.1:8123/work/view/index.html'); await pg.wait_for_function('window.V')
        await pg.evaluate("V.size(520,900)"); print(await pg.evaluate("u=>V.load('a',u)", url))
        ims = []
        for a in (0, 45, 90, 180): 
            import math; x, z = math.sin(math.radians(a)) * 4.2, math.cos(math.radians(a)) * 4.2
            ims.append(img(await pg.evaluate(f"V.shot({x},0.1,{z},0,0,0,28)")))
        ims.append(img(await pg.evaluate("V.shot(0.25,0.85,1.0,0,0.8,0,28)")))
        ims.append(img(await pg.evaluate("V.shot(-0.9,-0.05,0.9,-0.46,-0.12,0,28)")))
        grid(ims, 6, out); await b.close()
asyncio.run(main(sys.argv[1], sys.argv[2]))
