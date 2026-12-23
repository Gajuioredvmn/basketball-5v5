# 開場先發介紹每個人的近照（看肩膀）：introcu.py out.jpg [從第幾位=0] [幾位=5] [倍率=1.2]；存成 out_k.jpg
from play import *
import base64
async def main():
    out = sys.argv[1]; k0 = int(sys.argv[2]) if len(sys.argv) > 2 else 0; n = int(sys.argv[3]) if len(sys.argv) > 3 else 5; pr = sys.argv[4] if len(sys.argv) > 4 else '1.2'
    async with G(port=8412, q=f'manual&fast&pr={pr}&botinput', size=(1688, 780)) as g:
        await g.ev('()=>{const g=__g;g.S.qlen=300;g.newGame();}')
        for k in range(k0, k0 + n):
            r = await g.ev('(k)=>{const g=__g;let n=0;while(g.S.introCard!==k&&n<4000){g.tick(1);if(n%10===0)g.render(10/60);n++;}for(let i=0;i<30;i++){g.tick(1);if(i%10===0)g.render(10/60);}g.render(1/60);return [n,g.S.introT,g.S.phase,document.querySelector("canvas").toDataURL("image/jpeg",0.93)];}', k); print(k, r[:3])
            open(f'{out[:-4]}_{k}.jpg', 'wb').write(base64.b64decode(r[3].split(',')[1]))
asyncio.run(main())
