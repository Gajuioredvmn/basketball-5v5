# 故意弄壞狀態，看會不會自己恢復發球
from play import *
async def main():
    async with G(port=8233, q='auto&fast&pr=.5&norender&q=300&speed=4', size=(400, 240)) as g:
        await asyncio.sleep(6); print('before', await g.ev('[__g.S.phase,__g.S.gameT]'))
        await g.ev("()=>{const g=__g;for(let i=0;i<4000&&g.S.phase!=='live';i++)g.tick(1);window.__bad=g.players[3].A;g.players[3].A=null;}"); await asyncio.sleep(2)
        print('broken', await g.ev('[__g.S.phase,__g.S.gameT]')); await g.ev("()=>{__g.players[3].A=window.__bad;}"); await asyncio.sleep(1)
        print('A back', await g.ev('[__g.S.phase,__g.S.gameT,__g.ball.state]'))
        await g.ev("()=>{const g=__g;for(let i=0;i<4000&&g.S.phase!=='live';i++)g.tick(1);g.ball.state='held';g.ball.holder={pos:null};}"); await asyncio.sleep(.2); print('bad holder', await g.ev('[__g.S.phase,__g.S.gameT,__g.ball.state]'))
        await asyncio.sleep(6); print('after', await g.ev('[__g.S.phase,__g.S.gameT,__g.ball.state]')); await asyncio.sleep(6); print('after', await g.ev('[__g.S.phase,__g.S.gameT,__g.ball.state]')); print(len(g.err), g.err[:3])
asyncio.run(main())
