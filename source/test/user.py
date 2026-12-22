# 模擬玩家亂按：看有沒有錯誤、控制有沒有反應
from play import *
JS = '''async (N)=>{ const g=__g,S=g.S,I=g.inp,W=window; const st=W.__us=W.__us||{err:null,t:0,ev:{},n:0,hold:0,dir:0,mag:0}; for(let i=0;i<N;i++){ st.t+=1/60; if(st.n--<=0){ st.n=10+Math.random()*50|0; st.dir=Math.random()*6.28; st.mag=Math.random()<.2?0:.5+Math.random()*.5; I.sprintHeld=Math.random()<.4; const c=g.ctrl; if(c&&g.ball.holder===c&&Math.random()<.6){ const bx=S.attack[0]*12.725; st.dir=Math.atan2(-c.pos.z,bx-c.pos.x); st.mag=1; } }
   I.x=Math.cos(st.dir)*st.mag; I.z=Math.sin(st.dir)*st.mag; I.mag=st.mag; const r=Math.random(); if(st.hold>0){ st.hold--; if(st.hold===0){ I.b1=false; I.b1Up=true; } } else if(r<.012){ I.b1=true; I.b1Down=true; st.hold=8+Math.random()*50|0; } else if(r<.02) I.b2Down=true; else if(r<.035) I.b4Down=true;
   if(S.phase==='intro') S.introT=99; if(S.phase==='break') document.getElementById('brkBtn').click(); if(S.phase==='timeout'){ S.showT=0; document.getElementById('subGo').click(); } if(S.phase==='over'){ st.over=1; break; }
   try{ g.tick(1);}catch(e){ st.err=(e.stack||String(e)).slice(0,900); break; } const c=g.ctrl; if(c){ const k=c.action||(c.moveOn>0?'move:'+c.moveKind:c.appr?'appr':c.post?'post':null); if(k&&k!==st.lk) st.ev[k]=(st.ev[k]||0)+1; st.lk=k; } }
 return JSON.stringify({err:st.err,t:st.t,ph:S.phase,q:S.quarter,sc:S.score,ev:st.ev,stats:S.stats[0]}); }'''
async def main():
    async with G(q='manual&fast&pr=.3&norender&botinput', size=(500, 240)) as g:
        await g.pg.click('#start'); r = None
        for i in range(int(sys.argv[1]) if len(sys.argv) > 1 else 30):
            r = json.loads(await g.ev(JS, 900)); 
            if r['err'] or r['ph'] == 'over': break
        print(json.dumps(r, ensure_ascii=False)); sh = await g.ev('(window.__shots||[]).filter(s=>s.team===0)'); print([(s['k'], s['d'], s['p'], s['make'], s['res']) for s in sh][:40]); print('\n'.join((await g.ev('window.__log'))[:40]))
asyncio.run(main())
