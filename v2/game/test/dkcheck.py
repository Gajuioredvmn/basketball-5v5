# 電腦切入時：能不能灌、防守距離、速度、體力 → 看灌籃為什麼沒發生
from play import *
async def main():
    async with G(q='auto&manual&fast&pr=.5&norender&q=180', size=(600, 300)) as g:
        print(await g.ev('''()=>__g.players.map(p=>[p.name,p.role,p.dunk?1:0,+p.reach.toFixed(2),p.jmp,p.slash,+((3.05+.17-p.reach)/p.jmp).toFixed(2)])'''))
        r = await g.ev('''()=>{const g=__g,L=[];const prev=new Map();for(let i=0;i<60*700;i++){g.tick(1);for(const p of g.players){if(p.action==='layup'&&prev.get(p)!=='layup'){let cd=9;for(const o of g.players)if(o.team!==p.team){cd=Math.min(cd,Math.hypot(o.pos.x-p.pos.x,o.pos.z-p.pos.z));}const s=g.S.attack[p.team];L.push([p.name,p.dunk?1:0,+(3.22-p.reach).toFixed(2),+p.sta.toFixed(2),+Math.hypot(p.vel.x,p.vel.z).toFixed(1),+cd.toFixed(1),+Math.hypot(p.pos.x-s*12.725,p.pos.z).toFixed(1),p.slash]);}prev.set(p,p.action);}if(g.S.phase==='over')break;}return L}''')
        d = [x for x in r if x[1]]; print(len(r), '次上籃；會灌的人', len(d)); [print(x) for x in d]
asyncio.run(main())
