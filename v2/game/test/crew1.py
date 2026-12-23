# 轉播台單人近照   crew1.py out.jpg [C A D]
from play import *
async def main():
    ims = []
    async with G(q='manual&fast&pr=1.6&q=180', size=(420, 460)) as g:
        await g.ev('()=>{const g=__g;g.newGame();for(let i=0;i<60;i++)g.tick(1);}')
        for v in (sys.argv[2] if len(sys.argv) > 2 else 'CAD'):
            for ang in (0, .9):
                e = await g.ev('''([v,a])=>{const g=__g;document.querySelectorAll('#hud,#sub,#letterbox,.btns,#joy,#meter,#tbtn,#ui').forEach(e=>e.style.visibility='hidden');for(let k=0;k<30;k++)g.tick(1);g.render();const p=g.staff.find(p=>p.v===v),m=g.camera,P=p.A.body.P,y=P[5*3+1];m.position.set(p.pos.x+Math.sin(a)*1.25,y+.06,p.pos.z+Math.cos(a)*1.25);m.fov=32;m.aspect=innerWidth/innerHeight;m.updateProjectionMatrix();m.lookAt(p.pos.x,y-.04,p.pos.z);m.updateMatrixWorld();p.A.body.lod(0);g.stage.blur(2.5);g.stage.render(m);return y;}''', [v, ang]); print(v, e); ims.append(await g.shot(q=92))
    grid(ims, 6, sys.argv[1], 90)
asyncio.run(main())
