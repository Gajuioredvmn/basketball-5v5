from play import *
async def main():
    async with G(port=8442, q='manual&fast&pr=1&botinput', size=(480, 300)) as g:
        print(await g.ev('()=>{const g=__g;g.newGame();for(let i=0;i<30;i++)g.tick(1);return g.staff.filter(p=>p.hair).map(p=>{const f=p.hair.fit;return JSON.stringify({m:p.model,s:f.s.map(v=>+v.toFixed(3)),t:f.t.map(v=>+v.toFixed(3)),C:f.C.map(v=>+v.toFixed(3)),r:f.r.map(v=>+v.toFixed(3)),top:+f.top.toFixed(3),brow:+f.brow.toFixed(3),k:+f.k.toFixed(3),chains:p.hair.chains.map(c=>({b:c.b,L:c.L.map(v=>+v.toFixed(3)),R:c.R.map(v=>+v.toFixed(3)),base:c.base.toArray().map(v=>+v.toFixed(3))}))});});}'))
asyncio.run(main())
