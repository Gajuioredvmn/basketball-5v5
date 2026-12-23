# 比較原地站姿：持球慢步、停下來、被貼身，近看姿勢  python3 spot.py out.jpg
from play import *
async def main():
    ims = []
    async with G(q='manual&fast&pr=1.4&botinput', size=(420, 470)) as g:
        await g.ev('document.querySelectorAll("#hud,#sub,.btns,#joy").forEach(e=>e.style.visibility="hidden")')
        await g.ev('()=>{const g=__g;g.startPractice(false);window.P=g.ctrl;}')
        for mag, ang in ((0, 0), (.35, 0), (.35, 90), (.7, 180), (0, 0)):
            for k in range(3):
                await g.ev('''([m,a])=>{const g=__g,I=g.inp;for(let i=0;i<38;i++){I.mag=m;I.x=Math.cos(a*Math.PI/180);I.z=Math.sin(a*Math.PI/180);if(Math.abs(P.pos.x)>11||Math.abs(P.pos.z)>5){g.setPos(P,4,0,Math.PI/2);}g.tick(1);}g.render(1/60);P.A.body.lod(0);const c=g.camera;c.position.set(P.pos.x+3.4,1.4,P.pos.z+2.6);c.fov=32;c.aspect=420/470;c.updateProjectionMatrix();c.lookAt(P.pos.x,.95,P.pos.z);c.updateMatrixWorld();g.stage.render(c);}''', [mag, ang]); ims.append(await g.shot(q=90))
        grid(ims, 15, sys.argv[1], 88)
asyncio.run(main())
