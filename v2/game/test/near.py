# 半場近景跟拍：看大家的站姿與跑位  python3 near.py out.jpg 開始秒 [格數] [間隔tick] [張寬]
from play import *
async def main():
    out, t0 = sys.argv[1], float(sys.argv[2]); n = int(sys.argv[3]) if len(sys.argv) > 3 else 12; dt = int(sys.argv[4]) if len(sys.argv) > 4 else 12; ims = []
    async with G(q='auto&manual&fast&pr=1.6', size=(900, 480)) as g:
        await g.ev('document.querySelectorAll(".btns,#joy,#tbtn,.ib,#pad,#hud,#msg,#sub,#score").forEach(e=>e.style.visibility="hidden")')
        await g.ev(f'()=>{{const g=__g;for(let i=0;i<{int(t0*60)};i++){{g.tick(1);if(g.S.phase==="intro")g.S.introT=99;}}let k=0;while(!(g.S.phase==="live"&&g.S.fc)&&k++<3000)g.tick(1);window.CX=null;}}')
        for i in range(n):
            L = await g.ev('''([dt])=>{const g=__g;for(let i=0;i<dt;i++)g.tick(1);g.render(1/60);for(const p of g.players)p.A.body.lod(0);const c=g.camera,b=g.ball.pos,s=Math.sign(b.x)||1;const tx=b.x*.5+s*4.4;CX=CX==null?tx:CX+(tx-CX)*.35;c.position.set(CX*.85,3.5,12.2);c.fov=34;c.aspect=900/480;c.updateProjectionMatrix();c.lookAt(CX,1.05,-.4);c.updateMatrixWorld();g.stage.render(c);return g.S.phase+' '+(g.ball.holder?g.ball.holder.name+':'+(g.ball.holder.action||''):g.ball.state)}''', [dt]); ims.append((await g.shot(q=90)).resize((900, 480))); print(i, L)
        grid(ims, 3, out, 84)
asyncio.run(main())
