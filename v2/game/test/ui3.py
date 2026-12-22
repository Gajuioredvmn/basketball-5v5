# 不同手機尺寸的主畫面與比賽畫面、左手配置
from play import *
async def main():
    ims = []
    for i, size in enumerate(((844, 340), (667, 331), (915, 412), (780, 360))):
        async with G(port=8150 + i, q='manual&fast&pr=1', size=size) as g:
            await g.ev('for(let i=0;i<20;i++)__g.tick(6);__g.CAM.cut=true;__g.render(1/60)'); await g.pg.wait_for_timeout(500); a = await g.shot(q=88)
            if size[0] == 667: await g.ev('document.querySelector(\'#setp .opt[data-s="lefty"] button[data-v="1"]\').click()')
            await g.ev('document.getElementById("start").click()'); await g.ev('__g.S.introT=99;__g.tick(2)'); await g.ev('''()=>{const g=__g;let k=0,c=0;for(;k<9000;k++){g.tick(1);if(g.S.phase==='live'&&g.ball.state==='held'&&g.ball.holder.team===0&&g.S.fc&&++c>50)break;}}'''); await g.ev('for(let i=0;i<10;i++){__g.step(3)}'); await g.ev('__g.hud()'); await g.pg.wait_for_timeout(300); b = await g.shot(q=88)
            for x in (a, b): c = Image.new('RGB', (915, 412), (60, 60, 60)); c.paste(x, (0, 0)); ims.append(c)
    grid(ims, 2, '/tmp/ui3.jpg', 86)
asyncio.run(main())
