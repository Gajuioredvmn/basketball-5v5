# 轉播台近照   booth.py out.jpg [camx camy camz lookx looky lookz fov] ...（可多組鏡頭）
from play import *
async def main():
    A = sys.argv; C = [float(x) for x in A[2:]] or [0, 1.55, -5.2, 0, 1.15, -10, 34]; ims = []
    async with G(q='manual&fast&pr=1.2&botinput&q=180', size=(1100, 560)) as g:
        await g.ev('()=>{const g=__g;g.newGame();for(let i=0;i<120;i++)g.tick(1);}')
        for i in range(0, len(C), 7):
            c = C[i:i + 7]
            await g.ev('''c=>{const g=__g;document.querySelectorAll('#hud,#sub,.btns,#joy,#meter,#tbtn,#ui').forEach(e=>e.style.visibility='hidden');for(let k=0;k<20;k++)g.tick(1);g.render();const m=g.camera;m.position.set(c[0],c[1],c[2]);m.fov=c[6];m.aspect=innerWidth/innerHeight;m.updateProjectionMatrix();m.lookAt(c[3],c[4],c[5]);m.updateMatrixWorld();g.stage.render(m);}''', c); ims.append(await g.shot(q=90))
    grid(ims, min(len(ims), 2), A[1], 88)
asyncio.run(main())
