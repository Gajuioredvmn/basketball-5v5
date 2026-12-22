from play import *
async def main():
    ims = []
    async with G(q='manual&fast&pr=1&botinput', size=(844, 390)) as g:
        await g.ev('''()=>{document.querySelectorAll('.opt[data-k="c0"] button')[3].click();document.querySelectorAll('.opt[data-k="c1"] button')[6].click();}'''); await g.ev('__g.tick(30);__g.render(1)'); await g.pg.wait_for_timeout(500); ims.append(await g.shot(q=88))
        await g.ev('document.getElementById("start").click()'); await g.ev('__g.S.introT=99;__g.tick(2)')
        for ql in ('low', 'mid', 'high'):
            await g.ev('(q)=>document.querySelector(`#setp .opt[data-s="quality"] button[data-v="${q}"]`).click()', ql); await g.ev('__g.tick(240)'); await g.ev('for(let i=0;i<10;i++)__g.step(3)'); await g.ev('__g.hud()'); await g.pg.wait_for_timeout(300); ims.append(await g.shot(q=88))
        grid(ims, 2, '/tmp/low.jpg', 88)
asyncio.run(main())
