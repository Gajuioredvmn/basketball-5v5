# 電腦的出手品質：shot_choice.py 秒數 clubs 種子。差球＝時間還剩 6 秒以上、期望得分卻不到 0.85
import sys, asyncio, json, collections, statistics as st
from play import G
JS=r'''([seed,secs])=>{const g=__g,S=g.S,DT=1/30;globalThis.LITE=1;globalThis.SQL=[];let r=seed;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};S.qlen=180;S.diff=1;g.newGame();for(let i=0;i<secs*30;i++){if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;g.tick(1,DT);if(g.CIN.p){g.CIN.skip=true;g.cineStep(DT)}}return SQL}'''
async def main():
    secs, clubs, seed = (sys.argv[1:] + ['1200', '0,1', '51'][len(sys.argv) - 1:])[:3]
    async with G(port=8893, q='auto&manual&fast&pr=.3&norender&q=180&clubs=' + clubs, size=(400, 240)) as g:
        L = await g.ev(JS, [int(seed), int(secs)])
    ev = lambda x: x['p'] * (3 if x['three'] and x['dr'] > 6.5 else 2)
    bad = [x for x in L if ev(x) < .85 and x['sc'] > 6]
    print(len(L), '球　平均期望得分 %.2f　差球 %.0f%%' % (st.mean(map(ev, L)), 100 * len(bad) / len(L)))
    C = collections.Counter(x['k'] + ('3' if x['three'] else '') for x in L)
    for k, n in C.most_common(): print('  ', k, n, '差球', sum(x['k'] + ('3' if x['three'] else '') == k for x in bad))
    assert len(bad) / len(L) < .31, '差球太多'
asyncio.run(main())
