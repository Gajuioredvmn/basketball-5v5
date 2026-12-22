from play import *
async def main():
    async with G(q='auto&manual&fast&pr=.5&norender&q=180', size=(600, 300)) as g:
        for k in range(3):
            r = await g.ev('''()=>{const g=__g;let p=null;for(let i=0;i<60*3000;i++){g.tick(1);if(g.S.phase==='over')g.newGame();p=g.players.find(q=>q.action==='dunkcatch');if(p)break;}if(!p)return null;const L=[];for(let i=0;i<120;i++){g.tick(1);const P=p.A.body.P;L.push([i,p.action,+P[1].toFixed(3),+P[0].toFixed(2),+P[2].toFixed(2),g.S.phase,p.A.an.act?+(p.A.an.f-p.A.an.act.c.s).toFixed(1):0,g.ball.state]);}return [p.name,L]}''')
            if not r: print('none'); continue
            print(r[0]); L = r[1]
            for a, b in zip(L, L[1:]):
                d = b[2] - a[2]
                if abs(d) > .1 or a[1] != b[1]: print(a, b, round(d, 3))
asyncio.run(main())
