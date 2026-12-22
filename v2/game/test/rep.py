from play import *
async def main():
    async with G(q='auto&manual&fast&pr=.5&q=180', size=(844, 390)) as g:
        ims = []; kinds = sys.argv[1:] or ['layup', 'jump']
        for kd in kinds:
            k = await g.ev('''(kd)=>{const g=__g;let k=0;for(;k<40000;k++){const h=g.players.find(p=>p.action&&(kd==='layup'?(p.action==='layup'||p.action==='dunk'):p.action==='shoot')&&p.actT<.05);if(g.S.phase==='live'&&h)break;g.tick(1);if(g.S.phase==='over')g.newGame();}return k}''', kd)
            # 往前錄 1.5 秒已經過了，從這裡開始錄
            await g.ev('''()=>{const g=__g;for(let i=0;i<150;i++){g.step(2);}}'''); r = await g.ev('''(kd)=>{const g=__g;const s=Math.sign(g.ball.pos.x);g.S.highlight={side:s,kind:kd,who:null};return g.startReplay()}''', kd); print(kd, k, r)
            for i in range(8): await g.ev('for(let i=0;i<14;i++)__g.step(2)'); await g.ev('__g.hud()'); ims.append((await g.shot(q=88)))
        grid(ims, 4, '/tmp/rp.jpg', 86)
asyncio.run(main())
