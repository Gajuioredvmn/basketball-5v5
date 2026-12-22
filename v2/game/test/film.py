import sys, asyncio, json; sys.path[:0] = ['/home/claude/work/view']; from lib import *
async def film(name, steps, out, cols=12, size=(230, 300), side=1.57, dist=5.2, h=1.3, colr=(0x1d4fd8, 0xffffff), abs_=False, port=8123, fov=30):
    serve(port)
    async with async_playwright() as p:
        b = await browser(p); pg = await b.new_page(); pg.on('pageerror', lambda e: print('ERR', e)); await pg.goto(f'http://127.0.0.1:{port}/work/game/test/t2.html'); await pg.evaluate(f'T.size({size[0]},{size[1]})'); await pg.evaluate('T.init()'); await pg.evaluate(f'T.add("{name}",{colr[0]},{colr[1]})'); ims = []; log = []
        for n, dt, g, st in steps:
            for _ in range(n): log.append(await pg.evaluate('([n,d,g,s])=>T.run(n,d,g,s)', [name, dt, g, st])); ims.append(img(await pg.evaluate(f'T.shot("{name}",{side},{dist},{h},{fov},.85,{str(abs_).lower()})')))
        await b.close()
    grid(ims, cols, out); print([(round(x[0], 1), round(x[1], 1), x[3]) for x in log][::4])
if __name__ == '__main__':
    V = lambda s, a: dict(vx=s * __import__('math').sin(a), vz=s * __import__('math').cos(a)); k = sys.argv[1] if len(sys.argv) > 1 else 'a'
    if k == 'a': asyncio.run(film('p1', [(3, .1, V(0, 0), 'free'), (14, .1, V(5, 0), 'free'), (13, .1, V(5, 1.57), 'free'), (10, .1, V(0, 0), 'free'), (8, .1, V(1.4, 1.57), 'free')], '/tmp/f1.jpg'))
    if k == 'b': asyncio.run(film('p5', [(6, .12, {**V(0, 0), 'yaw': 0}, 'def'), (14, .12, {**V(2.8, 1.57), 'yaw': 0}, 'def'), (14, .12, {**V(2.8, -1.57), 'yaw': 0}, 'def'), (14, .12, {**V(2.2, 3.14), 'yaw': 0}, 'def')], '/tmp/f2.jpg', side=.4))
    if k == 'c': asyncio.run(film('p1', [(6, .1, V(0, 0), 'dribR'), (16, .1, V(4.8, 0), 'dribR'), (14, .1, V(4.8, 1.57), 'dribR'), (12, .1, V(0, 0), 'dribR')], '/tmp/f3.jpg', side=-1.2))
