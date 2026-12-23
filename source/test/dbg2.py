from play import *
async def main():
    async with G(q='auto&manual&fast&pr=.5&norender&q=180', size=(500, 300)) as g:
        print(await g.ev('''()=>{const g=__g,S=g.S,c={};let last='',log=[];for(let i=0;i<40000;i++){try{g.tick(1);}catch(e){return ['ERR',i,(e.stack||e+'').slice(0,600)];}if(S.phase==='intro')S.introT=99;c[S.phase]=(c[S.phase]||0)+1;const k=S.phase+(S.ft?':'+S.ft.stage+(S.ft.b?(S.ft.b.has?'/ref':S.ft.b.to?'/give':'/toRef'):''):'');if(k!==last&&(S.phase==='ft'||last.startsWith('ft')))log.push([i,k,g.ball.state]);last=k;}return [c,S.fk,S.score,log.slice(0,40)]}'''))
asyncio.run(main())
