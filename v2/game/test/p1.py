from play import *
async def main():
    async with G() as g:
        print(await g.ev('JSON.stringify({phase:__g.S.phase, n:__g.players.length})'))
        for i in range(6):
            t = time.time(); await g.ev('__g.tick(60)'); a = time.time() - t; t = time.time(); await g.ev('__g.render(1/60);__g.hud()'); print(i, 'tick60', round(a, 2), 'render', round(time.time() - t, 2), await g.ev('JSON.stringify({ph:__g.S.phase,b:__g.ball.state,p:__g.ball.pos.toArray().map(v=>+v.toFixed(2)),h:__g.ball.holder&&__g.ball.holder.name,cl:__g.S.clock,sc:__g.S.score})')); await g.shot(f'/tmp/g{i}.jpg')
        print(await g.ev('(window.__log||[]).join("\\n")')); print('ERR', g.err[:5])
asyncio.run(main())
