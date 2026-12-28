"""暫停畫面：啦啦隊看得到（沒有面板蓋住）、音樂開關、左下角直接換人、按「回到比賽」才結束。  timeout_show.py [輸出.jpg] [寬 高]"""
import sys
from play import *
async def main():
    a = sys.argv; W, H = (int(a[2]), int(a[3])) if len(a) > 3 else (834, 326); ims = []
    async with G(q='manual&fast&pr=1.3&q=180&botinput', size=(W, H)) as g:
        await g.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)', timeout=120000)
        await g.ev('''()=>{const g=__g,S=g.S;g.newGame();S.introT=99;for(let i=0;i<60*40&&!(S.phase==='live'&&g.ball.state==='held'&&g.ball.holder.team===0&&S.gameT>4);i++){g.tick(1);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}}document.getElementById('callTO').click();if(S.phase!=='timeout')g.callTimeout(0);}''')
        assert await g.ev("__g.S.phase") == 'timeout'
        async def run(sec): await g.ev('n=>{for(let i=0;i<n;i++){__g.tick(2);__g.camStep(1/30);}__g.step(2)}', int(sec * 30)); await g.pg.wait_for_timeout(120)
        async def shot(): await g.ev('()=>{for(let i=0;i<2;i++)__g.step(2)}'); ims.append(await g.shot(q=90))
        await run(.5); await shot(); await run(2); await shot(); await run(6); await shot()
        S = '()=>({ph:__g.S.phase,panel:document.getElementById("subp").classList.contains("show"),tos:document.getElementById("tos").classList.contains("show"),five:[...document.querySelectorAll("#toFive .tc b")].map(x=>+x.textContent),bench:[...document.querySelectorAll("#toBench .tc b")].map(x=>+x.textContent),court:__g.teams[0].map(p=>p.num)})'
        s = await g.ev(S); assert not s['panel'] and s['tos'] and s['five'] == s['court'] and not s['bench'], s
        five = s['five']; await g.pg.click('#toFive .tc >> nth=1'); s = await g.ev(S); assert len(s['bench']) == 5, s; await shot(); inn = s['bench'][0]
        await g.pg.click('#toBench .tc >> nth=0'); s = await g.ev(S); assert s['five'][1] == inn and not s['bench'], s
        for sec in (5, 5, 5): await run(sec); await shot()
        box = await g.ev('()=>{const r=e=>{const b=document.querySelector(e).getBoundingClientRect();return [b.left,b.top,b.right,b.bottom]};return {five:r("#toFive"),go:r("#toGo"),w:innerWidth,h:innerHeight}}'); print(box); assert box['five'][2] < box['go'][0] and box['go'][2] <= box['w'] and box['go'][3] <= box['h'], box
        await run(40); s = await g.ev(S); assert s['ph'] == 'timeout' and not s['panel'], s   # 不按就一直看得到
        await g.pg.click('#toGo'); await run(1); s = await g.ev(S); print(five, '→', s['court'], s['ph']); assert s['ph'] == 'inbound' and inn in s['court'] and not s['tos'] and not g.err, (s, g.err)
    grid(ims, 2, a[1] if len(a) > 1 else '/tmp/timeout_show.jpg', 90); print('通過')
asyncio.run(main())
