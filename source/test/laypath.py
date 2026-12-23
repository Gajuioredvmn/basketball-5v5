# 上籃出手點與球路：有沒有「從籃框正下方往上丟、被籃框擋住」   laypath.py [秒數=600] [種子=1]
from play import *; import collections
async def main():
    a = sys.argv; sec = int(a[1]) if len(a) > 1 else 600; sd = int(a[2]) if len(a) > 2 else 1
    async with G(q='auto&manual&fast&pr=.3&norender&q=600', size=(300, 200)) as g:
        await g.ev('(seed)=>{let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};window.__lay=[];window.__shots=[];window.__lp=[];}', sd)
        for i in range(sec // 20):
            await g.ev('''()=>{const g=__g,S=g.S,B=g.ball;for(let i=0;i<1200;i++){if(S.phase==="intro")S.introT=99;if(S.phase==="replay")S.replay.t=99;if(S.phase==="timeout")S.showT=0;if(S.phase==="over")g.newGame();if(S.phase==="break")document.getElementById("brkBtn").click();const n=__shots.length,m=__lay.length;g.tick(1);
 if(__lay.length>m&&__shots.length>n){const x=__shots[__shots.length-1];x.lay=__lay[__lay.length-1];x.hit=0;x.up=0;window.CUR=x;}const x=window.CUR;if(x&&B.shotRec===x&&!x.done){if(B.rimTouched&&!x.hit){x.hit=1;x.up=+(B.vel.y>0||B.pos.y<3.05?1:0);x.hy=+B.pos.y.toFixed(2);}if(x.res==='in'||B.state!=='shot'){x.done=1;x.end=B.state;x.bl=!!(B.shot==null);}}}}''')
        L = [x for x in await g.ev('window.__shots') if x['k'] == 'layup' and x.get('lay')]; n = len(L); print('上籃', n, '沒有乾淨球路', sum(not x['lay'][0] for x in L), '出手時球在籃框正下方(<36cm)', sum(x['h'] < .36 for x in L), '低於 2.8 公尺', sum(x['y'] < 2.8 for x in L))
        print('出手離籃框中心 分布', {k: sum(k <= x['h'] < k + .1 for x in L) for k in (0, .1, .2, .3, .4, .5, .6, .7, .8, 1, 1.5, 2)}); M = [x for x in L if x['make'] and x['res'] != 'in']; print('判定進卻沒進', len(M), [(x['c'], x['h'], x['y'], x['lay'], x.get('hit'), x.get('hy'), x.get('end')) for x in M][:20]); print('沒路的', [(x['c'], x['h'], x['y'], x['lay'], x['make'], x['res']) for x in L if not x['lay'][0]][:20]); print(g.err[:2])
        c = collections.Counter(); m = collections.Counter()
        for x in L: k = x['c'][:2]; c[k] += 1; m[k] += x['res'] == 'in'
        print({k: f'{m[k]}/{c[k]}' for k in c})
asyncio.run(main())
