# 看每個模型的臉與上半身   faces.py out.jpg rf co1 co2 ch1 p1 ...
from play import *
async def main():
    A = sys.argv; ims = []
    async with G(q='manual&fast&pr=1.2&botinput', size=(300, 380)) as g:
        await g.ev('document.querySelectorAll("#hud,#sub,.btns,#joy,#meter,#tbtn").forEach(e=>e.style.visibility="hidden")'); await g.ev('__g.startPractice(false)'); await g.ev('()=>{const g=__g;g.ball.pos.set(0,-5,0);g.ballMesh.visible=false;}')
        for n in A[2:]:
            r = await g.ev('''n=>{const g=__g,all=[...g.roster[0],...g.roster[1],...g.staff];const q=all.find(p=>p.model===n&&p.A);if(!q)return 'none';for(const p of all)if(p.A)p.A.body.group.visible=false;q.hidden=false;q.A.body.group.visible=true;q.A.an.act=null;q.A.an.ov=null;q.A.drop();q.A.look=null;q.A.reach=[null,null];g.setPos(q,1,1.5,0.25);q.A.setMode('free');q.A.an.goal.vx=q.A.an.goal.vz=0;for(let i=0;i<50;i++)q.A.update(1/60);q.A.body.lod(0);const c=g.camera,H=q.A.body.P[13*3+1],hd=q.A.body.P;let y=0;for(let k=0;k<22;k++)y=Math.max(y,hd[k*3+1]);c.position.set(q.pos.x+.25,y+.05,q.pos.z+2.1);c.fov=30;c.aspect=300/380;c.updateProjectionMatrix();c.lookAt(q.pos.x,y-.2,q.pos.z);c.updateMatrixWorld();g.stage.render(c);return q.name||n;}''', n); print(n, r); ims.append(await g.shot(q=90))
    grid(ims, 7, A[1], 88)
asyncio.run(main())
