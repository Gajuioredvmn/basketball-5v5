import sys, asyncio, json; sys.path[:0] = ['/home/claude/work/view', '/home/claude/work/mo']; from lib import *; from mo import *
async def main():
    names = sys.argv[1].split(','); serve(8124)
    async with async_playwright() as p:
        b = await browser(p); pg = await b.new_page(); pg.on('pageerror', lambda e: print('ERR', e)); await pg.goto('http://127.0.0.1:8124/work/game/test/t1.html'); await pg.evaluate('T.size(1700,760)')
        c = load_cmu(glob.glob(f'{EXT}/cmu/data/**/143_32.bvh', recursive=True)[0]); D = c.D[5:6]; L = locals_(D)[0]; info = {}
        for i, n in enumerate(names):
            pl = not n[:2] in ('rf', 'co', 'ch', 'ms'); info[n] = await pg.evaluate('([n,p,t])=>T.add(n,n,p,t)', [n, 0xc62828 if i % 2 else 0x1d3f91, 0xffffff if i % 2 else 0xf2c14e])
            await pg.evaluate('([n,L,r])=>T.pose(n,L,r)', [n, L.ravel().tolist(), [(i - (len(names) - 1) / 2) * .95, 1.0 * info[n][0], 0]])
        w = len(names) * .95; ims = [img(await pg.evaluate(f'T.shot([0,1.5,{w*1.9}],[0,1.05,0],16)')), img(await pg.evaluate(f'T.shot([0,1.5,{-w*1.9}],[0,1.05,0],16)'))]; grid(ims, 1, sys.argv[2]); await b.close()
asyncio.run(main())
