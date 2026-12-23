# 開場主播台：照真正的流程走到聊天，隔一段時間拍一張   boothtalk.py out.jpg [張數=12] [間隔秒=.8] [ZOOM=1 臉部放大]
from play import *
import os
async def main():
    out = sys.argv[1]; N = int(sys.argv[2]) if len(sys.argv) > 2 else 12; GAP = float(sys.argv[3]) if len(sys.argv) > 3 else .8; Z = os.environ.get('ZOOM'); ims = []
    async with G(q='manual&fast&pr=1.5&botinput&q=180&vo', size=(1000, 460)) as g:
        await g.ev('()=>{const g=__g;g.newGame();document.querySelectorAll("#hud,#sub,.btns,#joy,#meter,#tbtn,#letterbox,#introCard").forEach(e=>e.style.visibility="hidden");}')
        for i in range(600):
            if await g.ev('()=>{const g=__g;g.tick(3);g.render(1/20);return g.S.boothOn;}'): break
        for k in range(N):
            r = await g.ev('''(n)=>{const g=__g;for(let i=0;i<n;i++){g.tick(1);if(i%4===0)g.updateFaces(4/60);}g.render(1/60);const c=g.camera;return g.crew.map(p=>{const P=p.A.body.P,v=new g.THREE.Vector3(P[15],P[16]+.06,P[17]).project(c),w=new g.THREE.Vector3(P[15],P[16]+.06+.17,P[17]).project(c);return [p.v,(v.x+1)*500,(1-v.y)*230,Math.abs(w.y-v.y)*230,g.speaking&&g.speaking(p.v)?1:0];});}''', int(GAP * 60)); im = await g.shot(q=94)
            if Z:
                s = im.width / 1000
                for v, x, y, h, sp in r:
                    if 0 < x < 1000: ims.append(im.crop((int((x - h) * s), int((y - h) * s), int((x + h) * s), int((y + h) * s))).resize((330, 330), Image.LANCZOS))
            else: ims.append(im)
        print(len(ims), g.err[:2]); grid(ims, 6 if Z else 3, out, 88)
asyncio.run(main())
