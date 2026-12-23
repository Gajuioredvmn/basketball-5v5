# 自然比賽裡的灌籃定格：inkgame.py out.jpg 幾次 種子 [每場最多幾萬格]
from play import *
async def main():
    a = sys.argv; out = a[1]; want = int(a[2]); seed = int(a[3]); lim = int(a[4]) if len(a) > 4 else 60000; ims = []
    async with G(port=8150 + seed % 30, q='auto&manual&fast&ink&pr=1.4&q=300', size=(844, 390)) as g:
        await g.pg.wait_for_function('__g.INKER', timeout=30000)
        await g.ev(f'()=>{{let s={seed}*7919;Math.random=()=>{{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}};}}')
        used = 0; got = 0; stats = {}
        while used < lim and got < want:
            r = await g.ev('''([N])=>{const g=__g,S=g.S;let i=0;for(;i<N;i++){const d=g.cineStep(1/60);if(g.CIN.st==='rise'&&g.CIN.t>0.30)break;if(d>0)g.tick(1,d);if(S.phase==='intro')S.introT=99;if(S.phase==='replay')S.replay.t=99;}return [i,g.CIN.st,g.CIN.p&&g.CIN.p.name,g.CIN.p&&g.CIN.p.A.an.act&&g.CIN.p.A.an.act.name,g.CIN.shot&&g.CIN.shot.k,S.phase];}''', [3000]); used += r[0] + 1
            if r[1] != 'rise': continue
            print(r[2:], end=' ')
            await g.ev('__g.cineFrame(1/60)'); ims.append(await g.shot(q=90)); seq = []
            for k in range(400):
                st = await g.ev('()=>{const r=__g.cineFrame(1/60);return [r[0],__g.CIN.t,__g.CIN.p&&__g.CIN.p.action]}')
                if st[0] and (not seq or seq[-1] != st[0]): seq.append(st[0])
                if st[0] == 'ink1' and abs(st[1] - .3) < .009: ims.append(await g.shot(q=90))
                if st[0] == 'ink2' and abs(st[1] - .3) < .009: ims.append(await g.shot(q=90))
                if st[0] == 'back' and (abs(st[1] - .7) < .009 or abs(st[1] - 1.3) < .009): ims.append(await g.shot(q=90))
                if not st[0]: break
            print(seq, round(st[1], 2), st[2]); got += 1
            while len(ims) % 5: ims.append(Image.new('RGB', ims[0].size))
        print('用了', used, '格', g.err[:3])
    if ims: grid(ims, 5, out, 86)
asyncio.run(main())
