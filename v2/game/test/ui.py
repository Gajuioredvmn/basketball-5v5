from play import *
async def main():
    async with G(q='manual&fast&pr=2', size=(844, 390)) as g:
        await g.ev('for(let i=0;i<20;i++)__g.tick(6);__g.CAM.cut=true;__g.render(1/60)'); await g.pg.wait_for_timeout(900); await g.shot('/tmp/u0.jpg', 90)
        await g.pg.click('#start'); print(await g.ev('__g.S.phase'))
        await g.ev('__g.tick(90);__g.render(1.5)'); await g.shot('/tmp/u1.jpg', 90)
        await g.ev('__g.tick(180);__g.render(3)'); await g.shot('/tmp/u2.jpg', 90)
        await g.ev('__g.tick(120);__g.render(2)'); await g.pg.wait_for_timeout(600); await g.shot('/tmp/u3.jpg', 90)
        await g.ev('__g.S.introT=99;__g.tick(2);__g.render(1);__g.hud()'); await g.pg.wait_for_timeout(500); await g.ev('__g.tick(30);__g.render(1);__g.hud()'); await g.shot('/tmp/u4.jpg', 90); print(await g.ev('__g.S.phase'))
asyncio.run(main())
