# 每個人上半身近看（正面、背面）：領口、袖口、號碼、皮膚有沒有雜點   chest.py out.jpg [lod]
from play import *
async def main():
    ims = []; lod = int(sys.argv[2]) if len(sys.argv) > 2 else 0
    async with G(q='manual&fast&pr=2&norender&q=180', size=(300, 300)) as g:
        await g.ev('document.querySelectorAll("#hud,#sub,.btns,#joy,#meter,#tbtn,#letterbox,#intro,#tac,#pad").forEach(e=>e.style.visibility="hidden")')
        await g.ev('()=>{const g=__g;g.newGame();for(let i=0;i<20;i++)g.tick(1);g.S.introT=99;for(let i=0;i<200;i++)g.tick(1);}')
        for b in (0, 3.14):
            for t in (0, 1):
                for i in range(10):
                    await g.ev('''([t,i,b,l])=>{const g=__g,p=g.roster[t][i],A=p.A;g.render(1/60);for(const o of [...g.roster[0],...g.roster[1],...g.refs,...g.side.coaches])if(o.A)o.A.body.group.visible=o===p;A.an.hipY=0;if(!p.onCourt){if(A.an.act)A.an.endAct();p.amb=null;A.setMode('rest');A.an.goal.vx=A.an.goal.vz=0;A.an.place(0,3,0);for(let k=0;k<30;k++)A.update(1/30);}A.body.lod(l);const P=A.body.P,c=g.camera,f=A.an.root.yaw+b;c.position.set(P[9]+Math.sin(f)*1.35,P[10]+.12,P[11]+Math.cos(f)*1.35);c.fov=32;c.aspect=1;c.updateProjectionMatrix();c.lookAt(P[9],P[10]+.02,P[11]);c.updateMatrixWorld();g.stage.render(c);}''', [t, i, b, lod]); ims.append(await g.shot(q=92))
        grid([x.resize((250, 250), Image.LANCZOS) for x in ims], 10, sys.argv[1], 90)
asyncio.run(main())
