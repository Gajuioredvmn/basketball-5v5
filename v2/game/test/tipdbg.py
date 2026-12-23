from play import *
async def main():
    async with G(q='auto&manual&fast&pr=.5&norender&q=60', size=(400, 260)) as g:
        for k in range(4):
            print(await g.ev('''()=>{const g=__g,S=g.S;g.newGame&&0;let L=[];for(let i=0;i<900;i++){g.tick(1);if(S.phase==='intro')S.introT=99;if(S.phase==='tipoff'&&S.tip&&S.tip.tossed){const r=[+S.timer.toFixed(2),+g.ball.pos.y.toFixed(2)];for(const t of [0,1]){const c=g.teams[t][4],P=c.A.body.P,q=13*3;r.push(+P[q+1].toFixed(2),+Math.hypot(P[q]-g.ball.pos.x,P[q+1]-g.ball.pos.y,P[q+2]-g.ball.pos.z).toFixed(2),+c.reach.toFixed(2));}L.push(r.join(' '));}if(S.phase==='live'){L=L.slice(-3);L.push('win '+g.ball.lastTeam);break;}}return L;}'''))
            await g.ev('()=>{__g.newGame(__g.S.series||null);}') if False else None
            break
asyncio.run(main())
