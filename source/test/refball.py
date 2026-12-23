# 死球時球的去向：每次死球記錄每個階段花多久、球有沒有一格跳太遠   refball.py [秒數=400] [種子=5] [門檻=.45]
from play import *
import collections
JS = r'''([T,seed,TH])=>{const g=__g,S=g.S;let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};const out=[],J=[],f2=x=>+(+x).toFixed(2);let L=null,cur=null,lp=null,n=0;
 for(let i=0;i<T*60;i++){const b0=[g.ball.pos.x,g.ball.pos.y,g.ball.pos.z],ph0=S.phase,st0=S.rb?S.rb.st:'-';g.tick(1);n++;if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;if(S.phase==='break')document.getElementById("brkBtn").click();if(S.phase==='timeout'){S.showT=0;document.getElementById("subGo").click();}
  const key=S.phase+(S.rb?':'+S.rb.st:'')+(S.phase==='inbound'&&S.ib?'/'+S.ib.step:'')+(S.phase==='ft'&&S.ft?'/'+S.ft.stage:'');if(S.phase==='dead'&&ph0!=='dead'&&S.next!=='end'&&!(S.next&&S.next.live)){cur={t:f2(S.gameT),next:S.next.ft?'罰球':S.next.kind,L:[]};out.push(cur);lp=null;}
  if(S.rb&&S.rb.st==='loose'&&S.rb.t>1.6&&n%30===0){const f=S.rb.f;J.push(['卡住',f2(S.gameT),f2(S.rb.t),f&&f.name,f&&(f.action||f.A.mode),f&&[f2(f.pos.x),f2(f.pos.z)],[f2(g.ball.pos.x),f2(g.ball.pos.y),f2(g.ball.pos.z)],f&&f.A.an.act&&f.A.an.act.name,f&&!!f.fallen,f&&!!f.pairing]);}if(cur){if(key!==lp){cur.L.push([key,0]);lp=key;}cur.L[cur.L.length-1][1]+=1/60;if(S.phase==='live'){cur=null;}}
  const d=Math.hypot(g.ball.pos.x-b0[0],g.ball.pos.y-b0[1],g.ball.pos.z-b0[2]);if(d>TH&&['dead','inbound','ft'].includes(S.phase))J.push([f2(S.gameT),f2(d),ph0+'→'+key,st0,b0.map(f2),[g.ball.pos.x,g.ball.pos.y,g.ball.pos.z].map(f2),!!(g.CU&&g.CU.p)]);}
 return [out,J];}'''
async def main():
    a = sys.argv
    async with G(port=8268, q='auto&manual&fast&pr=.5&norender&q=300', size=(400, 240)) as g:
        O, J = await g.ev(JS, [int(a[1]) if len(a) > 1 else 400, int(a[2]) if len(a) > 2 else 5, float(a[3]) if len(a) > 3 else .45]); print('死球', len(O), g.err[:2])
        for o in O[:26]: print(o['t'], o['next'], ' '.join(f'{k}{v:.1f}' for k, v in o['L'][:16]), '共', round(sum(v for _, v in o['L']), 1))
        print('球一格跳太遠', len(J)); [print('  ', *j) for j in J[:14]]
asyncio.run(main())
