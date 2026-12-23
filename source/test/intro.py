# 開場介紹與跳球：python3 intro.py out.jpg
from play import *
async def main():
    out = sys.argv[1]; ims = []
    async with G(q='manual&fast&pr=1.2&botinput', size=(844, 390)) as g:
        await g.ev('()=>{const g=__g;g.S.qlen=300;g.newGame();}')
        for k in range(16):
            await g.ev('()=>{const g=__g;for(let i=0;i<48;i++){g.tick(1);if(i%8===0)g.render(8/60);}g.render(1/60);}'); ims.append(await g.shot(q=88))
        print(await g.ev('window.__log')); grid(ims, 4, out, 86)
asyncio.run(main())
