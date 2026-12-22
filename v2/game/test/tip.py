# 反覆開新比賽，確認跳球一定會結束
from play import *
async def main():
    async with G(q='auto&manual&fast&pr=.5&norender&q=180', size=(600, 300)) as g:
        r = await g.ev('''()=>{const g=__g,S=g.S,R=[];let mx=0;for(let n=0;n<300;n++){g.newGame();let k=0;for(;k<60*25;k++){g.tick(1);if(S.phase==='live')break;}mx=Math.max(mx,k);if(k>=60*25){const h=g.ball.holder;R.push({n,ph:S.phase,tip:S.tip&&Object.fromEntries(Object.entries(S.tip).filter(([a,b])=>typeof b!=='object')),ball:[g.ball.state,g.ball.pos.toArray().map(v=>+v.toFixed(2)),h&&h.name],pl:g.players.map(p=>[p.name,+p.pos.x.toFixed(1),+p.pos.z.toFixed(1),p.action,p.A.an.act&&p.A.an.act.name,p.A.an.act&&+(p.A.an.f-p.A.an.act.c.s).toFixed(1),!!p.scripted])});if(R.length>1)break;}g.tick((Math.random()*600)|0);}return {mx,R}}'''); print(json.dumps(r, ensure_ascii=False)[:3500])
asyncio.run(main())
