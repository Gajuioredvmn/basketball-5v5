# 開場球員介紹的近照（看肩膀）：introshot.py out.jpg [張數=8] [解析度倍率=2]
from play import *
async def main():
    out = sys.argv[1]; n = int(sys.argv[2]) if len(sys.argv) > 2 else 8; pr = sys.argv[3] if len(sys.argv) > 3 else '2'; ims = []
    async with G(port=8411, q=f'manual&fast&pr={pr}&botinput', size=(844, 390)) as g:
        await g.ev('()=>{const g=__g;g.S.qlen=300;g.newGame();}')
        for k in range(n):
            await g.ev('()=>{const g=__g;for(let i=0;i<66;i++){g.tick(1);if(i%8===0)g.render(8/60);}g.render(1/60);}'); ims.append(await g.shot(q=92))
        grid(ims, 2, out, 90)
asyncio.run(main())
