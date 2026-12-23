# 反覆開新比賽找例外：python3 newg.py [場數] [每場 tick] [intro 是否播完]
from play import *
JS = '''([n,T,k0])=>{const g=__g,out=[];for(let k=0;k<n;k++){try{if(k%5===4){g.S.mode='game';}g.newGame();}catch(e){out.push(['newGame',k+k0,(e.stack||String(e)).slice(0,700)]);continue;}if(g.S.fk===undefined)out.push(['nofk',k+k0]);try{for(let i=0;i<T;i++)g.tick(1);}catch(e){out.push(['tick',k+k0,g.S.phase,g.S.gameT,(e.stack||String(e)).slice(0,700)]);}if(out.length>4)break;}return out;}'''
async def one(i, n, T):
    async with G(port=8210 + i, q='auto&manual&fast&pr=.5&norender&q=60', size=(400, 240)) as g:
        R = []
        for k in range(0, n, 6): R += await g.ev(JS, [6, T, k])
        return R, g.err[:3]
async def main():
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 60; T = int(sys.argv[2]) if len(sys.argv) > 2 else 1500
    for r, e in await asyncio.gather(*[one(i, n // 2, T) for i in range(2)]): print(len(r), r[:3], e)
asyncio.run(main())
