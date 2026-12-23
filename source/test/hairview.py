# 頭髮檢查：轉播台聊天時連拍雅琪（或指定主播）的半身   hairview.py out.jpg [張數=8] [間隔秒=.35] [主播代號=D]   PR 解析度倍率
from play import *
import os, base64
async def main():
    out = sys.argv[1]; N = int(sys.argv[2]) if len(sys.argv) > 2 else 8; GAP = float(sys.argv[3]) if len(sys.argv) > 3 else .35; who = sys.argv[4] if len(sys.argv) > 4 else 'D'; PR = float(os.environ.get('PR', '3')); ims = []
    async with G(port=8441, q=f'manual&fast&pr={PR}&botinput&q=180&vo', size=(1000, 460)) as g:
        await g.ev('()=>{const g=__g;g.newGame();}')
        for i in range(600):
            if await g.ev('()=>{const g=__g;g.tick(3);g.render(1/20);return g.S.boothOn;}'): break
        for k in range(N):
            r = await g.ev('''([n,who])=>{const g=__g;for(let i=0;i<n;i++){g.tick(1);g.render(1/60);}const c=g.camera,cv=g.renderer.domElement,p=g.crew.find(p=>p.v===who),P=p.A.body.P,v=new g.THREE.Vector3(P[15],P[16]+.02,P[17]).project(c),w=new g.THREE.Vector3(P[15],P[16]+.02+.17,P[17]).project(c);return [(v.x+1)/2*cv.width,(1-v.y)/2*cv.height,Math.abs(w.y-v.y)/2*cv.height,cv.toDataURL('image/jpeg',.94)];}''', [int(GAP * 60), who])
            im = Image.open(io.BytesIO(base64.b64decode(r[3].split(',')[1]))).convert('RGB'); x, y, h = r[:3]
            ims.append(im.crop((int(x - h * 2.0), int(y - h * 1.5), int(x + h * 2.0), int(y + h * 2.5))).resize((400, 400), Image.LANCZOS))
        print(len(ims), g.err[:2]); grid(ims, 4, out, 90)
asyncio.run(main())
