from play import *
async def main():
    async with G(q='manual&fast&pr=.3&norender', size=(300, 200)) as g:
        print(await g.ev('''()=>{const db=__g.db,o={};const r=[];for(const n of ['lu1','lu2','lu3','lu4','jp1','jp4']){const c=db.by[n];const rel=Math.round(c.s+(c.i.rel??c.i.apex));const L=[];for(let f=0;f<=(c.i.off||20);f+=4){db.rootDelta(c.s+f,rel,false,o);L.push([f,+Math.hypot(o.x,o.z).toFixed(2)])}r.push(n+' '+JSON.stringify(c.i)+' '+JSON.stringify(L))}return r.join('\\n')}'''))
asyncio.run(main())
