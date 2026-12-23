# 肢體語言統計：跑比賽，記錄誰在什麼時候做了什麼  lang.py 秒 種子
from play import *
JS = '''([T,seed])=>{let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};const g=__g,S=g.S;g.newGame();S.introT=99;const N={},PH={},last=new Map(),dur=[],cut=[];let pairs=0,hits=0,max=0;const st=new Map();
 for(let i=0;i<T*60;i++){g.tick(1);g.ctrl=null;if(S.phase==="intro")S.introT=99;if(S.phase==="replay")S.replay.t=99;if(S.phase==="timeout")S.showT=0;if(S.phase==="over"){g.newGame();S.introT=99;}if(S.phase==="break"){document.getElementById("brkBtn").click();}
  let act=0;for(const p of g.players){const o=p.blOn;if(o)act++;if(o&&last.get(p)!==o){last.set(p,o);N[o.n]=(N[o.n]||0)+1;PH[S.phase]=(PH[S.phase]||0)+1;st.set(p,[o,i]);}else if(!o&&st.has(p)){const [q,t0]=st.get(p);st.delete(p);dur.push([q.n,(i-t0)/60]);}}max=Math.max(max,act);for(const q of g.BLQ.pairs){if(!q._c){q._c=1;pairs++;}if(q.snd&&!q._h){q._h=1;hits++;}}}
 return {N,PH,pairs,hits,max,short:dur.filter(d=>d[1]<.35).length,n:dur.length,t:S.gameT};}'''
async def main():
    a = sys.argv
    async with G(q='manual&fast&pr=.5&q=300&botinput', size=(480, 222)) as g:
        r = await g.ev(JS, [int(a[1]) if len(a) > 1 else 240, int(a[2]) if len(a) > 2 else 1]); N = r.pop('N'); print(r); print(len(N), 'kinds', sum(N.values()), 'times'); print(' '.join(f'{k}:{v}' for k, v in sorted(N.items(), key=lambda x: -x[1]))); print(g.err[:3])
asyncio.run(main())
