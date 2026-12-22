# 每一格更新花多少 CPU（毫秒）與各部分占比
from play import *
async def main():
    async with G(q='auto&manual&fast&pr=.5&norender', size=(600, 300)) as g:
        await g.ev('()=>{const g=__g;for(let i=0;i<1500;i++){g.tick(1);if(g.S.phase==="intro")g.S.introT=99;}}')
        print(await g.ev('''()=>{const g=__g;const t=performance.now();for(let i=0;i<1800;i++)g.tick(1);const a=(performance.now()-t)/1800;const mem=performance.memory?performance.memory.usedJSHeapSize/1e6|0:0;const A=g.players[3].A,t2=performance.now();for(let i=0;i<2000;i++)A.update(1/60);return {tick:+a.toFixed(3),actor:+((performance.now()-t2)/2000).toFixed(4),mem,sets:Object.fromEntries(Object.entries(g.sets).filter(e=>e[1]&&e[1].n).map(([k,s])=>[k,s.n]))}}'''))
asyncio.run(main())
