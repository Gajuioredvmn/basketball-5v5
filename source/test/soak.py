# 長時間耐久測試：找出卡住不動的狀況（同一階段、比賽時間都沒變超過 25 秒就列出現場）
from play import *
JS = '''(N)=>{const g=__g,S=g.S,W=window.W=window.W||{t:0,key:'',since:0,games:0};for(let i=0;i<N;i++){try{g.tick(1);}catch(e){return JSON.stringify({err:(e.stack||e+'').slice(0,900),t:W.t});}W.t+=1/60;if(S.phase==='over'){W.games++;g.newGame();}
 const h=g.ball.holder,key=[S.phase,S.clock.toFixed(1),S.shotClock.toFixed(1),S.score.join()].join('|');if(key!==W.key){W.key=key;W.since=W.t;}
 if(W.t-W.since>25){W.since=W.t;return JSON.stringify({stuck:key,t:W.t,ball:[g.ball.state,g.ball.pos.x.toFixed(1),g.ball.pos.y.toFixed(1),g.ball.pos.z.toFixed(1)],holder:h&&h.name,timer:S.timer,next:S.next&&{t:S.next.team,k:S.next.kind,ft:S.next.ft},ib:S.ib&&{team:S.ib.team,step:S.ib.step,t:S.ib.t,thr:S.ib.thrower&&S.ib.thrower.name,rec:S.ib.receiver&&S.ib.receiver.name,spot:S.ib.spot&&[S.ib.spot.x,S.ib.spot.z]},ft:S.ft&&{stage:S.ft.stage,t:S.ft.t,k:S.ft.k,n:S.ft.n,sh:S.ft.shooter.name},rep:!!S.replay,pl:g.players.map(p=>[p.name,p.pos.x.toFixed(1),p.pos.z.toFixed(1),p.action,p.A.an.act&&p.A.an.act.name,p.A.an.act&&(p.A.an.f-p.A.an.act.c.s).toFixed(1),!!p.scripted,!!p.walkTo,p.actT&&p.actT.toFixed(1),p.passTo&&p.passTo.name,!!p.A.an.pin])});}}
 return JSON.stringify({t:W.t,games:W.games,ph:S.phase});}'''
async def one(port, n):
    async with G(port=port, q='auto&manual&fast&pr=.5&norender&q=180', size=(600, 300)) as g:
        for k in range(n):
            r = json.loads(await g.ev(JS, 60 * 60))
            if 'stuck' in r or 'err' in r: print(port, json.dumps(r, ensure_ascii=False)[:3000]); return r
        print(port, r, '看門狗', await g.ev('JSON.stringify(window.__wd||[])'))
async def main(): await asyncio.gather(*[one(8140 + i, int(sys.argv[1])) for i in range(2)])
if __name__ == '__main__': asyncio.run(main())
