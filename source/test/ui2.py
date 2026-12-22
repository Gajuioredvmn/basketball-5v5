# 介面巡覽：主畫面、設定、暫停、換人、戰術、數據、熱區、左手配置、低畫質
from play import *
async def main():
    size = tuple(map(int, sys.argv[1].split('x'))) if len(sys.argv) > 1 else (844, 390)
    async with G(q='manual&fast&pr=1.5', size=size) as g:
        ims = []
        async def snap(w=350): await g.ev('__g.hud()'); await g.pg.wait_for_timeout(w); ims.append(await g.shot(q=88))
        ck = lambda sel: g.pg.evaluate(f'document.querySelector("{sel}").click()')
        await g.ev('for(let i=0;i<20;i++)__g.tick(6);__g.CAM.cut=true;__g.render(1/60)'); await snap(800)
        await ck('#setBtn'); await snap(); await ck('#setClose') if await g.ev('!!document.querySelector("#setClose")') else await g.ev('document.getElementById("setp").classList.remove("show")')
        await g.pg.evaluate('document.getElementById("start").click()'); await g.ev('__g.S.introT=99;__g.tick(2)')
        await g.ev('''()=>{const g=__g;let k=0;for(;k<4000;k++){g.tick(1);if(g.S.phase==='live'&&g.ball.state==='held'&&g.ball.holder.team===0&&g.S.fc)break;}}'''); await g.ev('for(let i=0;i<10;i++){__g.step(3)}'); await snap()
        await ck('#tbtn'); await snap(); await ck('#tbtn')
        await ck('#pbtn'); await snap(); 
        await ck('#lineup'); await snap(); await g.ev('document.getElementById("subp").classList.remove("show")')
        await ck('#boxBtn'); await snap(); 
        tabs = await g.ev('[...document.querySelectorAll("#brkStats button, .tabs button")].map(b=>b.textContent)'); print(tabs)
        await g.ev('[...document.querySelectorAll("button")].filter(b=>b.textContent==="投籃熱區").forEach(b=>b.click())'); await snap()
        await g.ev('document.getElementById("brk").classList.remove("show");__g.S.paused=false;document.getElementById("pause").classList.remove("show")')
        await g.ev('document.body.classList.add("lefty")'); await g.ev('__g.step(2)'); await snap()
        grid(ims, 2 if size[0] < 1000 else 2, '/tmp/ui2.jpg', 88); print(len(ims), ims[0].size)
asyncio.run(main())
