"""犯規分布：fouls.py 場數 clubs 每節秒數 → 每次犯規的種類、第幾次、時間、有沒有罰球"""
import sys,asyncio,os,collections; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from play import *
JS='''([seed,ql])=>{const DT=1/30,g=__g,S=g.S;globalThis.LITE=1;let r=seed;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};S.qlen=ql;S.diff=1;g.newGame();S.fk={};let last={},F=[],cur=null;for(let i=0;i<60*60*30;i++){if(S.phase==='over')break;if(S.phase==='intro')S.introT=99;g.tick(1,DT);if(g.CIN.p){g.CIN.skip=true;g.cineStep(DT)}
for(const k in S.fk)if((last[k]||0)!==S.fk[k]){last[k]=S.fk[k];cur={k,q:S.quarter,c:+S.clock.toFixed(0),tf:S.teamFouls.slice(),ft:0};F.push(cur)} if(S.phase==='ft'&&cur)cur.ft=1;if(S.phase==='inbound')cur=null}
return {F,score:S.score}}'''
async def main():
    ql=int(sys.argv[3]); K=collections.Counter(); first=[]; n=0; bad=0
    async with G(9400+os.getpid()%90,(300,200),f'auto&manual&fast&pr=.3&norender&clubs={sys.argv[2]}') as g:
        for k in range(int(sys.argv[1])):
            r=await g.ev(JS,[1031+k*7,ql]); n+=1; F=r['F']; first.append(tuple(F[0].values()) if F else None)
            for f in F: K[(f['k'],f['ft'])]+=1
            print(k,r['score'],' '.join(f"{f['k']}{'*' if f['ft'] else ''}(Q{f['q']} {f['c']})" for f in F),flush=True)
    print('每場',{str(k):round(v/n,1) for k,v in K.items()})
asyncio.run(main())
