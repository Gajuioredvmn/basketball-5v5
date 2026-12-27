# 接球連拍：從球到手前半秒到接住後  catchfilm.py out.jpg 種子 幾球
from play import *
async def main():
    a = sys.argv; ims = []; n = int(a[3])
    async with G(q='auto&manual&fast&pr=1.6&norender&q=180&seed=' + a[2], size=(300, 380)) as g:
        # The close-up must use the same vertices the fabric step updated.
        # Switching to the full model after a court-only step tore the hem.
        await g.ev('window.__g.CLOTH.full=true')
        await g.ev('document.querySelectorAll("#hud,#sub,.btns,#joy,#meter,#tbtn,#letterbox,#intro,#tac,#pad").forEach(e=>e.style.visibility="hidden")')
        for k in range(n):
            r = await g.ev('''()=>{const g=__g,S=g.S;g.tick(60);for(let i=0;i<20000;i++){g.tick(1);if(S.phase==='over')g.newGame();const b=g.ball,ps=b.pass;if(S.phase==='live'&&b.state==='pass'&&ps&&!ps.lob&&ps!==window.LPS&&ps.T-ps.t<.62&&ps.T>.45){window.LPS=ps;window.Q=ps.to;window.VA=null;return [ps.from.num,ps.to.num,+ps.T.toFixed(2),ps.bounce];}}return null}'''); print(r)
            for i in range(10):
                await g.ev('''(i)=>{const g=__g;g.tick(5);g.render(1/60);const c=g.camera,p=Q,P=p.A.body.P,b=g.ball.pos;if(p.A.body.dense)p.A.body.lod(0);if(VA==null){const u=Math.atan2(b.x-P[0],b.z-P[2]);VA=u+1.05;}c.position.set(P[0]+Math.sin(VA)*3.1,1.5,P[2]+Math.cos(VA)*3.1);c.fov=42;c.aspect=300/380;c.updateProjectionMatrix();c.lookAt(P[0]+Math.sin(VA-1.05)*.25,1.08,P[2]+Math.cos(VA-1.05)*.25);c.updateMatrixWorld();const near=[];for(const o of [...g.players,...g.refs]){if(o===p||!o.A)continue;const d=Math.hypot(o.pos.x-c.position.x,o.pos.z-c.position.z);if(d<1.7){o.A.body.group.visible=false;near.push(o);}}g.stage.render(c);for(const o of near)o.A.body.group.visible=true;}''', i); ims.append((await g.shot(q=88)).resize((225, 285), Image.LANCZOS))
        grid(ims, 10, a[1], 88)
asyncio.run(main())
