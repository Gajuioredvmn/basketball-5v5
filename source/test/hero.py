# 拍宣傳照：比賽中的灌籃、跳投、切入等瞬間（轉播鏡頭＋近景）
from play import *
async def main():
    async with G(q='auto&manual&fast&pr=2&q=180', size=(844, 390)) as g:
        await g.ev('document.querySelectorAll(".btns,#joy,#tbtn,.ib").forEach(e=>e.style.visibility="hidden");document.getElementById("brk").style.display="none"')
        async def until(cond, n=60 * 900): return await g.ev(f'(()=>{{const g=__g,S=g.S,ball=g.ball;let i=0;for(;i<{n};i++){{if(S.phase==="over")g.newGame();const P=g.players;if({cond})break;g.tick(1);}}return i}})()')
        async def cam(js): await g.ev('''(js)=>{const g=__g;g.step(1);const c=g.camera;const f=new Function('g','c','p',js);const p=g.players.find(q=>q.action==='hang'||q.action==='dunk')||g.players.find(q=>q.action==='shoot'||q.action==='layup')||g.ball.holder||g.players[0];f(g,c,p);c.updateProjectionMatrix();c.updateMatrixWorld();g.stage.render(c);}''', js)
        out = []
        async def snap(n): await g.ev('__g.hud()'); await g.pg.wait_for_timeout(200); im = await g.shot(q=93); im.save(f'/tmp/hero_{n}.jpg', quality=93); out.append(im)
        for k in range(3):
            print('dunk', await until("P.some(p=>p.action==='hang'&&p.actT>.12)")); await cam("const s=Math.sign(p.pos.x);c.position.set(s*(12.7-4.6),1.5,(k=>k)(3.6));c.fov=40;c.lookAt(s*12.4,2.35,0);"); await snap(f'dunk{k}'); await g.ev('__g.tick(240)')
        for k in range(2):
            print('shoot', await until("P.some(p=>p.action==='shoot'&&p.released&&p.actT<1&&ball.state==='shot'&&ball.shot.t<.12)")); await g.ev('for(let i=0;i<30;i++)__g.render(.05)'); await snap(f'shot{k}'); await g.ev('__g.tick(200)')
        for k in range(2):
            print('drive', await until("S.phase==='live'&&ball.holder&&ball.holder.drib&&Math.hypot(ball.holder.vel.x,ball.holder.vel.z)>5&&Math.abs(ball.holder.pos.x)>6&&S.fc")); await cam("const h=g.ball.holder,s=Math.sign(h.pos.x);c.position.set(h.pos.x+s*4.6,1.35,h.pos.z+3.4);c.fov=36;c.lookAt(h.pos.x,1.05,h.pos.z);"); await snap(f'drive{k}'); await g.ev('__g.tick(200)')
        grid(out, 2, '/tmp/hero.jpg', 88)
asyncio.run(main())
