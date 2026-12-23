# 搶籃板時幾個人跳：python3 rebn.py [秒數] [種子]
from play import *
JS = '''([T,seed])=>{const g=__g,S=g.S;let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 const o={n:0,jump:{},same:{},late:0,lateSame:0,off:0,who:{},tip:0,wins:[0,0]};let reb=g.players.map(p=>p.st.reb);let P=g.players.slice();
 for(let i=0;i<T*60;i++){g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;const Q=g.players;if(Q.some((p,j)=>p!==P[j])){P=Q.slice();reb=P.map(p=>p.st.reb);continue;}
  Q.forEach((p,j)=>{if(p.st.reb>reb[j]){o.n++;o.who[p.role]=(o.who[p.role]||0)+1;const L=Q.filter(q=>q.action==='rebound'&&q.act),sm=L.filter(q=>q.team===p.team);o.jump[L.length]=(o.jump[L.length]||0)+1;o.same[sm.length]=(o.same[sm.length]||0)+1;for(const q of L)if(q!==p&&q.act.ev.grab-q.A.an.f>3){o.late++;if(q.team===p.team)o.lateSame++;}if(g.ball.lastTeam===p.team)o.off++;}reb[j]=p.st.reb;});}
 return o;}'''
async def main():
    T = int(sys.argv[1]) if len(sys.argv) > 1 else 600; sd = int(sys.argv[2]) if len(sys.argv) > 2 else 1
    async def one(i):
        async with G(port=8250 + i, q='auto&manual&fast&pr=.5&norender&q=300', size=(400, 240)) as g: return await g.ev(JS, [T, sd + i])
    for r in await asyncio.gather(one(0), one(1)): print(r)
asyncio.run(main())
