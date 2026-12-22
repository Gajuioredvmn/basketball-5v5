# 開場跳球近景
from play import *
async def main():
    ims = []
    async with G(q='auto&manual&fast&pr=1.5', size=(600, 400)) as g:
        await g.ev('document.querySelectorAll(".btns,#joy,#tbtn,.ib,#pad,#hud,#msg,#sub,#score").forEach(e=>e.style.visibility="hidden")')
        await g.ev('()=>{const g=__g;for(let i=0;i<4000;i++){if(g.S.phase==="intro")g.S.introT=99;if(g.S.phase==="tipoff")break;g.tick(1);}}')
        for i in range(24):
            await g.ev('''()=>{const g=__g;for(let i=0;i<8;i++)g.tick(1);g.render(1/60);const c=g.camera;for(const p of [...g.players,...g.refs])p.A.body.lod(0);c.position.set(1.6,1.9,6.6);c.fov=38;c.aspect=1.5;c.updateProjectionMatrix();c.lookAt(0,1.75,0);c.updateMatrixWorld();g.stage.render(c);}'''); ims.append((await g.shot(q=88)).resize((360, 240), Image.LANCZOS)); 
        print(await g.ev('[__g.S.phase,__g.S.timer]')); grid(ims, 6, '/tmp/tip.jpg', 86)
asyncio.run(main())
