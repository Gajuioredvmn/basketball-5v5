# 啦啦隊的頭髮：場邊近拍連拍（跳舞／歡呼時頭髮怎麼甩）   dancehair.py out.jpg [鏡頭=danceL|danceR|show] [張數=8] [間隔格=6] [cheer=0|1|2]
# cheer：1 小歡呼（搖彩球）、2 大歡呼（跳）；show 鏡頭＝節間表演（中場）隊形
import os; from play import *
import base64
CAMS = dict(danceL=(-10.6, 1.45, -2.2, -14.4, 1.15, -4.0, 30), danceR=(10.6, 1.45, -2.2, 14.4, 1.15, -4.0, 30), danceLz=(-11.9, 1.55, -2.9, -14.5, 1.38, -3.75, 20), danceRz=(11.9, 1.55, -2.9, 14.5, 1.38, -3.75, 24), danceRw=(10.9, 1.5, -2.2, 14.5, 1.2, -4.1, 34), danceLw=(-10.9, 1.5, -2.2, -14.5, 1.2, -4.1, 34))
JS = r'''([C, n, cheer]) => { const g = __g; for (let i = 0; i < n; i++) { if (cheer && g.extras.cheerT < .5) g.extras.cheer(cheer > 1); g.tick(1); } g.render(1/60); const c = g.camera; c.position.set(C[0], C[1], C[2]); c.fov = C[6]; c.aspect = 1.5; c.updateProjectionMatrix(); c.lookAt(C[3], C[4], C[5]); c.updateMatrixWorld(); g.stage.render(c); return g.renderer.domElement.toDataURL('image/jpeg', .9); }'''
async def main():
    out = sys.argv[1]; cam = sys.argv[2] if len(sys.argv) > 2 else 'danceL'; N = int(sys.argv[3]) if len(sys.argv) > 3 else 8; gap = int(sys.argv[4]) if len(sys.argv) > 4 else 6; cheer = int(sys.argv[5]) if len(sys.argv) > 5 else 0; ims = []
    async with G(port=8448, q='auto&manual&fast&pr=1&noblur', size=(720, 480)) as g:
        await g.ev('document.querySelectorAll(".btns,#joy,#tbtn,.ib,#pad,#hud,#msg,#sub,#score").forEach(e=>e.style.visibility="hidden")')
        await g.ev('()=>{const g=__g;for(let i=0;i<900;i++){g.tick(1);if(g.S.phase==="intro")g.S.introT=99;}}')
        for k in range(N):
            d = await g.ev(JS, [[*CAMS[cam]], gap, cheer]); ims.append(Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGB'))
        print(await g.ev('[__g.S.phase, __g.side.dancers ? __g.side.dancers.map(d => d.amb + ":" + (d.hair ? d.hair.chains.length : -1)) : 0]'), g.err[:2])
    grid(ims, int(os.environ.get('COLS', 4)), out, 88)
asyncio.run(main())
