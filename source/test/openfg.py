# 敵隊命中率：玩家放著不動（等於常常漏人），看敵隊各種空檔、各位置的命中率，和「該進卻沒進」   openfg.py [秒數=900] [難度=1] [種子=1]
from play import *; import collections
async def main():
    a = sys.argv; sec = int(a[1]) if len(a) > 1 else 900; df = int(a[2]) if len(a) > 2 else 1; sd = int(a[3]) if len(a) > 3 else 1
    async with G(q='manual&fast&pr=.3&norender&botinput&q=600', size=(300, 200)) as g:
        await g.ev('([seed,df])=>{let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};const g=__g;g.S.diff=df;g.newGame();g.S.introT=99;window.__shots=[];}', [sd, df])
        for i in range(sec // 10):
            r = await g.ev('''()=>{const g=__g,S=g.S,I=g.inp;for(let i=0;i<600;i++){if(S.phase==="intro")S.introT=99;if(S.phase==="replay")S.replay.t=99;if(S.phase==="timeout"){S.showT=0;document.getElementById("subGo").click();}if(S.phase==="over")g.newGame();if(S.phase==="break")document.getElementById("brkBtn").click();
 const c=g.ctrl;I.mag=0;I.b1=I.b1Down=I.b1Up=false;if(c&&g.ball.holder===c&&S.phase==="live"){const bx=g.basketX(0),dx=bx-c.pos.x,dz=-c.pos.z,l=Math.hypot(dx,dz)||1;I.x=dx/l;I.z=dz/l;I.mag=l>1.5?1:0;I.sprintHeld=false;if(l<4.6&&!c.action){I.b1=true;I.b1Down=i%20===0;I.b1Up=false;}}g.tick(1);}return [S.phase,S.score.join("-"),window.__shots.length];}''')
        L = await g.ev('window.__shots'); print(r, g.err[:2])
        import json, os
        if os.environ.get('RAW'): json.dump(L, open(os.environ['RAW'], 'w'))
        for t in (1, 0):
            T = collections.defaultdict(lambda: [0, 0, 0, 0.])
            for x in L:
                if x['team'] != t: continue
                k = 'three' if x['three'] else x['k'] if x['k'] != 'jump' else ('mid' if x['d'] > 3 else 'short'); o = '貼身' if x['cd'] < 1.4 else '普通' if x['cd'] < 2.6 else '大空檔'
                for key in ((k, o), (k, '全部'), ('全部', o), ('全部', '全部')): q = T[key]; q[0] += 1; q[1] += x['res'] == 'in'; q[2] += bool(x['make']); q[3] += x['p']
            print('敵隊' if t else '我隊(AI＋亂按)')
            for k in sorted(T): q = T[k]; print(f'  {k[0]:7}{k[1]}  {q[0]:4}次  真的進 {q[1]/q[0]:.0%}  判定進 {q[2]/q[0]:.0%}  機率 {q[3]/q[0]:.0%}')
        bad = [x for x in L if x['make'] and x['res'] not in ('in', 'blk')]; print('被蓋', sum(x['res'] == 'blk' for x in L), '判定進卻沒進', len(bad), [(x['k'], x['c'], x['d'], x['y'], x['h']) for x in bad][:25])
asyncio.run(main())
