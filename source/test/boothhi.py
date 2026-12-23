# 轉播台高解析度截圖（直接取畫布）：boothhi.py out.jpg [張數=6] [間隔秒=.8]   ZOOM=1 只留三張臉放大；PR 解析度倍率
from play import *
import os, base64
async def main():
    out = sys.argv[1]; N = int(sys.argv[2]) if len(sys.argv) > 2 else 6; GAP = float(sys.argv[3]) if len(sys.argv) > 3 else .8; Z = os.environ.get('ZOOM'); PR = float(os.environ.get('PR', '2')); ims = []
    async with G(port=8440, q=f'manual&fast&pr={PR}&botinput&q=180&vo', size=(1000, 460)) as g:
        await g.ev('()=>{const g=__g;g.newGame();}')
        for i in range(600):
            if await g.ev('()=>{const g=__g;g.tick(3);g.render(1/20);return g.S.boothOn;}'): break
        for k in range(N):
            r = await g.ev('''(n)=>{const g=__g;for(let i=0;i<n;i++){g.tick(1);if(i%4===0)g.updateFaces(4/60);}g.render(1/60);const c=g.camera,cv=g.renderer.domElement;return [g.crew.map(p=>{const P=p.A.body.P,v=new g.THREE.Vector3(P[15],P[16]+.06,P[17]).project(c),w=new g.THREE.Vector3(P[15],P[16]+.06+.17,P[17]).project(c);return [p.v,(v.x+1)/2*cv.width,(1-v.y)/2*cv.height,Math.abs(w.y-v.y)/2*cv.height];}),cv.toDataURL('image/jpeg',.94)];}''', int(GAP * 60))
            im = Image.open(io.BytesIO(base64.b64decode(r[1].split(',')[1]))).convert('RGB')
            if Z:
                for v, x, y, h in r[0]:
                    if 0 < x < im.width: ims.append(im.crop((int(x - h * 1.25), int(y - h * 1.15), int(x + h * 1.25), int(y + h * 1.35))).resize((400, 400), Image.LANCZOS))
            else: ims.append(im)
        print(len(ims), g.err[:2]); grid(ims, 6 if Z else 2, out, 90)
asyncio.run(main())
