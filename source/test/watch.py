# 轉播鏡頭連續截圖（玩家看到的畫面）：python3 watch.py out.jpg [起始秒] [張數] [間隔 tick] [種子]
from play import *
async def main():
    a = sys.argv; out = a[1]; t0 = float(a[2]) if len(a) > 2 else 20; n = int(a[3]) if len(a) > 3 else 16; dt = int(a[4]) if len(a) > 4 else 15; ims = []
    async with G(q='auto&manual&fast&pr=1.2&q=300', size=(844, 390)) as g:
        if len(a) > 5: await g.ev(f'()=>{{let s={int(a[5])}*7919;Math.random=()=>{{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}};}}')
        await g.ev('(n)=>{const g=__g;for(let i=0;i<n;i++)g.tick(1);for(let i=0;i<20;i++)g.render(1/60);}', int(t0 * 60))
        for k in range(n):
            await g.ev('(n)=>{const g=__g;for(let i=0;i<n;i++){g.tick(1);g.updateCamera&&0;if(i%3===0)g.render(3/60);}g.render(1/60);}', dt); ims.append(await g.shot(q=88))
        grid(ims, 4, out, 86)
asyncio.run(main())
