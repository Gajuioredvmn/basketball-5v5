import sys, asyncio, json; sys.path[:0] = ['/home/claude/work/view', '/home/claude/work/mo']; from lib import *; from mo import *
C = EXT + '/cmu/data'; import glob
def cmu(n): return load_cmu(glob.glob(f'{C}/**/{n}.bvh', recursive=True)[0])
def frame(c, f, k=1.0, pos=(0, 0), yaw=None):
    D = c.D[f:f+1].copy(); h = c.hips[f].copy(); hd = heading(D)[0]; r = qaxis([0, 1, 0], np.array([(yaw or 0) - hd])); D = qmul(r[:, None], D); L = locals_(D)[0]; return L.ravel().tolist(), [pos[0], float(h[1]) * k, pos[1]]
async def main():
    serve()
    async with async_playwright() as p:
        b = await browser(p); pg = await b.new_page(); pg.on('console', lambda m: print('console', m.text)); pg.on('pageerror', lambda e: print('ERR', e)); await pg.goto('http://127.0.0.1:8123/work/game/test/t1.html'); await pg.evaluate('T.size(1500,800)')
        I = np.tile([0, 0, 0, 1.0], (22, 1)).ravel().tolist(); info = {}
        for i, (n, col, tr) in enumerate([('p1', 0x1d4fd8, 0xffffff), ('p5', 0xf2f2f2, 0xd62f2f), ('c1', 0x1d4fd8, 0xffffff), ('p7', 0xc8202a, 0xffd23a)]): info[n] = await pg.evaluate(f'T.add("{n}","{n}",{col},{tr})')
        print(info); await pg.evaluate('a=>{for(const [n,x] of a){T.pose(n,%s,[x,.97*T.bodies[n].c.k,0])}}' % json.dumps(I), [['p1', -2.6], ['p5', -.9], ['c1', .9], ['p7', 2.7]])
        ims = [img(await pg.evaluate('T.shot([0,1.4,9],[0,1.0,0],26)')), img(await pg.evaluate('T.shot([0,1.4,-9],[0,1.0,0],26)'))]; grid(ims, 1, '/tmp/t1a.jpg')
        cl = [cmu('102_05'), cmu('102_28'), cmu('124_05'), cmu('06_04')]; fs = [60, 150, 150, 100]
        for (n, x), c, f in zip([('p1', -2.6), ('p5', -.9), ('c1', .9), ('p7', 2.7)], cl, fs):
            L, rt = frame(c, min(f, len(c.D) - 1), info[n][0], (x, 0), .6); await pg.evaluate('([n,L,r])=>T.pose(n,L,r)', [n, L, rt])
        ims = [img(await pg.evaluate('T.shot([0,1.6,9],[0,1.0,0],26)')), img(await pg.evaluate('T.shot([5,2.2,-7],[0,1.0,0],28)'))]; grid(ims, 1, '/tmp/t1b.jpg'); await b.close()
asyncio.run(main())
