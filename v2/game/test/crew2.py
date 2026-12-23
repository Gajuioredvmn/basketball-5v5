# 轉播台單人特寫   crew2.py out.jpg [C A D] [角度清單=0,.8,-.8] [距離=.75] [看多高(相對頭)=-.12] [fov=34] [身體裸看=0]
from play import *
async def main():
    ims = []; a = sys.argv; who = a[2] if len(a) > 2 else 'CAD'; angs = [float(x) for x in (a[3] if len(a) > 3 else '0,.8,-.8').split(',')]; dist = float(a[4]) if len(a) > 4 else .75; dy = float(a[5]) if len(a) > 5 else -.12; fov = float(a[6]) if len(a) > 6 else 34
    async with G(q='manual&fast&pr=1.6&q=180', size=(520, 520)) as g:
        await g.ev('()=>{const g=__g;g.newGame();for(let i=0;i<60;i++)g.tick(1);document.querySelectorAll("#hud,#sub,#letterbox,.btns,#joy,#meter,#tbtn,#ui,#skip").forEach(e=>e.style.visibility="hidden");}')
        for v in who:
            for ang in angs:
                await g.ev('''([v,a,d,dy,fov])=>{const g=__g;g.tick(1);g.render();const p=g.staff.find(p=>p.v===v),m=g.camera,P=p.A.body.P,y=P[5*3+1]+dy,x=P[15],z=P[17];m.position.set(x+Math.sin(a)*d,y+.10,z+Math.cos(a)*d);m.near=.05;m.fov=fov;m.aspect=innerWidth/innerHeight;m.updateProjectionMatrix();m.lookAt(x,y,z);m.updateMatrixWorld();p.A.body.lod(0);g.stage.blur(3);g.stage.render(m);m.near=.3;}''', [v, ang, dist, dy, fov]); ims.append(await g.shot(q=93))
    grid(ims, len(angs), a[1], 92)
asyncio.run(main())
