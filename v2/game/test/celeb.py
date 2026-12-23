# 每位球員招牌慶祝  celeb.py out.jpg nums...
from play import *
async def main():
    A = sys.argv; ims = []; cols = 5
    async with G(q='manual&fast&pr=1.2&botinput', size=(330, 460)) as g:
        await g.ev('document.querySelectorAll("#hud,#sub,.btns,#joy,#meter,#tbtn").forEach(e=>e.style.visibility="hidden")'); await g.ev('__g.startPractice(false)'); await g.ev('()=>{const g=__g;g.ball.pos.set(0,-5,0);g.ballMesh.visible=false;}')
        for n in [int(x) for x in A[2:]]:
            r = await g.ev('''n=>{const g=__g,t=n>=100?1:0,q=g.roster[t].find(p=>p.num===n%100);window.P=q;for(const t2 of [0,1])for(const p of g.roster[t2])if(p.A)p.A.body.group.visible=false;q.hidden=false;q.A.body.group.visible=true;q.action=null;q.A.an.act=null;q.A.an.ov=null;q.A.drop();q.A.look=null;g.setPos(q,1,1.5,0.35);q.A.setMode('rest');q.A.an.goal.vx=q.A.an.goal.vz=0;for(let i=0;i<50;i++)q.A.update(1/60);window.OKC=g.sigCeleb(q);return [q.name,OKC];}''', n); print(n, r)
            for k in range(cols):
                await g.ev('''()=>{const g=__g,p=P;for(let i=0;i<22;i++){if(p.cel)g.celebHands(p);p.A.update(1/60);}p.A.body.lod(0);const c=g.camera;c.position.set(p.pos.x+1.5,1.6,p.pos.z+3.9);c.fov=32;c.aspect=330/460;c.updateProjectionMatrix();c.lookAt(p.pos.x,1.22*p.scale,p.pos.z);c.updateMatrixWorld();g.stage.render(c);}'''); ims.append(await g.shot(q=88))
        grid(ims, cols * 2, A[1], 86)
asyncio.run(main())
