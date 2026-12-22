from play import *
async def main():
    async with G(q='auto&manual&fast&pr=1&q=180', size=(844, 390)) as g:
        ims = []
        async def snap(): await g.ev('__g.hud()'); await g.pg.wait_for_timeout(420); ims.append(await g.shot(q=88))
        async def until(c, n=20000): return await g.ev(f'(()=>{{const S=__g.S,ball=__g.ball;let i=0;for(;i<{n};i++){{if({c})break;__g.tick(1);}}return i}})()')
        async def settle(k=60):
            for _ in range(6): await g.ev(f'__g.step({k // 6})')
        print('inbound', await until("S.phase==='inbound'&&S.ib&&S.ib.step==='wait'")); await settle(24); await snap()
        print('ft', await until("S.phase==='ft'&&S.ft&&S.ft.stage==='aim'&&S.ft.t>1.2")); await settle(6); await g.ev('for(let i=0;i<40;i++)__g.render(.05)'); await snap()
        print('ftshot', await until("S.ft&&S.ft.shooter.action==='ftshoot'&&S.ft.shooter.actT>.45")); await g.ev('__g.render(.05)'); await snap()
        # 暫停
        print('live', await until("S.phase==='live'&&ball.state==='held'&&ball.holder.team===0")); await g.ev('__g.callTimeout(0);document.getElementById("subp").classList.remove("show");__g.S.showT=99')
        await g.ev('__g.tick(150);for(let i=0;i<30;i++)__g.render(.05)'); await g.ev('document.getElementById("subp").classList.remove("show")'); await snap()
        await g.ev('__g.S.showT=3;__g.tick(1);for(let i=0;i<60;i++)__g.render(.05)'); await g.ev('__g.tick(240);for(let i=0;i<60;i++)__g.render(.05)'); await g.ev('document.getElementById("subp").classList.remove("show")'); await snap()
        await g.ev('__g.S.phase="timeout";document.getElementById("subGo").click()'); print(await g.ev('__g.S.phase'))
        # 重播
        print('score', await until("S.phase==='dead'&&S.lastScoreSide&&S.timer>.5&&S.next&&S.next.live")); 
        await g.ev('''()=>{const g=__g;let k=0;for(;k<30000;k++){if(g.S.phase==='live'&&g.ball.state==='shot'&&g.ball.shot&&g.ball.shot.make&&g.ball.shot.kind!=='ft')break;g.tick(1);} for(let i=0;i<70;i++)g.step(1); }'''); r = await g.ev('''()=>{const g=__g;g.S.highlight={side:Math.sign(g.ball.pos.x),kind:'layup',who:null};return g.startReplay()}'''); print('replay', r)
        for k in (60, 60): await g.ev(f'for(let i=0;i<{k};i++){{__g.tick(1)}};for(let i=0;i<20;i++)__g.render(.05)'); await snap()
        grid(ims, 2, '/tmp/st.jpg', 88)
asyncio.run(main())
