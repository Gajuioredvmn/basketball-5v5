"""校正電腦的估計：起手時看到的狀況 → 離手時實際的防守距離。用法 calibrate.py <回合數> <亂數> <輸出.jsonl> [防守] [選項JSON]"""
import asyncio,json,sys
import possessions as P
from play import G
async def main():
    N,seed,path=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3]; defs=(sys.argv[4] if len(sys.argv)>4 else 'man,zone').split(','); opt=json.loads(sys.argv[5]) if len(sys.argv)>5 else {}
    async with G(9100+seed%50,(520,300),'auto&manual&fast&pr=.3&norender&q=900') as g:
        await g.ev("()=>{__g.tick(60,1/60);globalThis.CAL=[]}")
        await g.pg.wait_for_function("()=>__g.roster.flat().every(p=>p.A)",timeout=60000); await g.ev(P.LIGHT)
        with open(path,'a') as f:
            for i in range(0,N,40):
                await g.ev(P.JS,[min(40,N-i),seed*1000+i,defs,opt])
                for x in await g.ev("()=>{const c=globalThis.CAL;globalThis.CAL=[];return c}"): f.write(json.dumps(x)+'\n')
                f.flush()
asyncio.run(main())
