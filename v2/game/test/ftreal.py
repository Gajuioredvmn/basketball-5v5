# 真實情境的罰球：讓球員在前場犯規後走完整個流程
from play import *
async def main():
    ims = []
    async with G(q='auto&manual&fast&pr=1.6&q=240', size=(900, 480)) as g:
        await g.ev('document.querySelectorAll(".btns,#joy,#tbtn,.ib,#pad,#hud,#msg,#sub,#score,#brk,#subp,#intro").forEach(e=>e.style.visibility="hidden")')
        print(await g.ev('''()=>{const g=__g,S=g.S;for(let i=0;i<120000;i++){g.tick(1);if(S.phase==='intro')S.introT=99;if(S.phase==='ft'){window.SS=S.attack[S.ft.team];return [S.phase,i,S.ft.n];}}return S.phase;}'''))
        L = []
        for i in range(24):
            L.append(await g.ev('''()=>{const g=__g,S=g.S;for(let i=0;i<24;i++)g.tick(1);g.render(1/60);for(const p of [...g.players,...g.refs])p.A.body.lod(0);const c=g.camera,s=window.SS;c.position.set(s*4.2,2.4,8.6);c.fov=38;c.lookAt(s*10.6,1.25,-.3);c.aspect=900/480;c.updateProjectionMatrix();c.updateMatrixWorld();g.stage.render(c);return [S.phase,S.ft&&S.ft.stage,S.ft&&+S.ft.t.toFixed(1),S.ft&&S.ft.b?(S.ft.b.has?'ref':S.ft.b.to?'give':'toRef'):'-',g.ball.state,+g.ball.pos.y.toFixed(1)].join(' ')}''')); ims.append((await g.shot(q=88)).resize((520, 277), Image.LANCZOS))
        print(L); grid(ims, 5, '/tmp/ft.jpg', 84)
asyncio.run(main())
