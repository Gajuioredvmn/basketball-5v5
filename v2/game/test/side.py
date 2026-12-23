# 場邊人員近景：板凳、教練、啦啦隊、吉祥物、裁判、攝影師  python3 side.py out.jpg [t0] [位置…]
from play import *
CAMS = dict(phK=(13.6, 1.1, 0.2, 16.3, .6, 1.95, 36), phK2=(-13.6, 1.1, 3.2, -16.3, .6, 4.55, 36), tabN=(1.2, 1.9, -6.2, -0.4, 1.05, -9.9, 40), phL=(-11.6, 1.2, 3.6, -16.3, .6, 3.4, 34), phR=(11.6, 1.2, 3.6, 16.3, .6, 3.6, 40), benchL=(-6.4, 1.7, -3.2, -7.2, 1.0, -9.2, 40), benchR=(6.4, 1.7, -3.2, 7.2, 1.0, -9.2, 40), danceL=(-9.2, 1.6, -1.6, -14.4, 1.0, -4.0, 40), danceR=(9.2, 1.6, -1.6, 14.4, 1.0, -4.0, 40), masc=(10.2, 1.5, 3.4, 14.4, 1.1, 3.4, 40), table=(0, 1.7, -3.0, 0, 1.0, -9.4, 42), photo=(9.6, 1.4, 5.2, 14.2, .7, 6.0, 42))
async def main():
    out = sys.argv[1]; t0 = float(sys.argv[2]) if len(sys.argv) > 2 else 20; names = sys.argv[3:] or list(CAMS); ims = []
    async with G(q='auto&manual&fast&pr=1.2', size=(720, 480)) as g:
        await g.ev('document.querySelectorAll(".btns,#joy,#tbtn,.ib,#pad,#hud,#msg,#sub,#score").forEach(e=>e.style.visibility="hidden")')
        await g.ev(f'()=>{{const g=__g;for(let i=0;i<{int(t0*60)};i++){{g.tick(1);if(g.S.phase==="intro")g.S.introT=99;}}}}')
        for n in names:
            C = [*CAMS[n]]
            for k in range(6):
                await g.ev('''([C])=>{const g=__g;for(let i=0;i<20;i++)g.tick(1);g.render(1/60);const c=g.camera;c.position.set(C[0],C[1],C[2]);c.fov=C[6];c.aspect=1.5;c.updateProjectionMatrix();c.lookAt(C[3],C[4],C[5]);c.updateMatrixWorld();g.stage.render(c);}''', [C]); im = await g.shot(q=88); ims.append(im.resize((480, 320), Image.LANCZOS))
            print(n, await g.ev('[__g.S.phase,__g.S.benchT]'))
        grid(ims, 6, out, 85)
asyncio.run(main())
