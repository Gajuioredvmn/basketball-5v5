from play import *
async def main():
    async with G(q='auto&manual&fast&pr=1.5&norender', size=(500, 500)) as g:
        await g.ev('()=>{const g=__g;for(let i=0;i<900;i++){g.tick(1);if(g.S.phase==="intro")g.S.introT=99;}}')
        print(await g.ev('''()=>{const g=__g,r=g.refs[0];g.side.amb(r,null);r.sig={k:'block',n:0,dir:1};const o=[];for(let i=0;i<60;i++){g.tick(1);if(i%10==0)o.push([r.amb,JSON.stringify(r.A.hands),[...r.A.body.fp[1]].map(x=>+x.toFixed(2)).join(),r.A.fp[1],+r.A.rw[1].toFixed(2)]);}return o}'''))
asyncio.run(main())
