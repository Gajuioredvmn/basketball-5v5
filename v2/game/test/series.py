# 系列賽流程＋其他隊色＋低畫質
from play import *
async def main():
    ims = []
    async with G(q='manual&fast&pr=1&botinput', size=(844, 390)) as g:
        async def snap(w=500): await g.ev('__g.hud()'); await g.pg.wait_for_timeout(w); ims.append(await g.shot(q=88))
        await g.ev('''()=>{document.querySelector('.opt[data-k="m"] button[data-v="series"]').click();document.querySelectorAll('.opt[data-k="c0"] button')[2].click();document.querySelectorAll('.opt[data-k="c1"] button')[5].click();}'''); await g.ev('__g.tick(30);__g.render(1)'); await snap()
        await g.ev('document.getElementById("start").click()'); print(await g.ev('[__g.S.phase,__g.S.mode,JSON.stringify(__g.S.series)]')); await g.ev('__g.S.introT=99;__g.tick(2);__g.S.qlen=25;__g.S.clock=25')
        for k in range(3):
            r = await g.ev('''()=>{const g=__g,S=g.S;let k=0;for(;k<60*900;k++){g.tick(1);if(S.phase==='break'){document.getElementById('brkBtn').click();S.clock=Math.min(S.clock,25);}if(S.phase==='over')break;}return [k,S.phase,S.score,JSON.stringify(S.series),document.getElementById('brkBtn').textContent]}'''); print(r)
            await g.ev('for(let i=0;i<20;i++)__g.step(3)'); await g.pg.wait_for_timeout(2200); await snap(); await g.ev('document.getElementById("brkBtn").click()'); print(await g.ev('[__g.S.phase,__g.S.mode,JSON.stringify(__g.S.series)]')); await g.ev('__g.S.introT=99;__g.tick(2);__g.S.qlen=25;__g.S.clock=25')
            if k == 0: await g.ev('__g.tick(500)'); await g.ev('for(let i=0;i<10;i++)__g.step(3)'); await snap()
        for ql in ('mid', 'low'):
            await g.ev('(q)=>document.querySelector(`#setp .opt[data-s="quality"] button[data-v="${q}"]`).click()', ql); await g.ev('__g.tick(300)'); await g.ev('for(let i=0;i<10;i++)__g.step(3)'); await snap()
        grid(ims, 2, '/tmp/ser.jpg', 88)
asyncio.run(main())
