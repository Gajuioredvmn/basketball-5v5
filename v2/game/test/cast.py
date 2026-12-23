# 播報排程測試：跑一段比賽，列出每句開始時間、誰講、講多久   python3 cast.py <秒數> [每節秒數]
from play import *; import json, os
VO = '&vo' if os.environ.get('VO') else ''
async def main():
    sec = int(sys.argv[1]) if len(sys.argv) > 1 else 120; q = int(sys.argv[2]) if len(sys.argv) > 2 else 60
    async with G(q=f'{"auto&" if len(sys.argv) > 3 else ""}manual&fast&pr=.5&norender&botinput&q={q}{VO}', size=(844, 390)) as g:
        await g.ev('(q)=>{const g=__g;window.__cast=[];window.__log=[];g.S.qlen=q;g.newGame();}', q); tt = 0; ph = []
        for i in range(sec * 2):
            r = await g.ev('()=>{const g=__g;try{g.tick(30);}catch(e){return "ERR "+(e.stack||e)}return g.S.phase}');
            if str(r).startswith('ERR'): print(r[:900]); break
            if r == 'break': await g.ev('document.getElementById("brkBtn").click()')
        L = await g.ev('window.__cast'); json.dump(L, open('/tmp/cast.json', 'w'), ensure_ascii=False); T = [0] * int(L[-1][0] * 10 + 100)
        for a in L:
            if a[2] == '--': continue
            for k in range(int(a[0] * 10), int((a[0] + a[3]) * 10)): T[k] += 1
        for a in L: print('%6.1f %4.1f  %s%s' % (a[0], a[3], {'A': '明峰　', 'C': '　阿翔　', 'D': '　　雅琪　'}[a[1]], a[4]))
        n = int(L[-1][0] * 10); print('句數', len(L), '有人講話 %.0f%%' % (100 * sum(x > 0 for x in T[:n]) / n), '重疊 %.1f%%' % (100 * sum(x > 1 for x in T[:n]) / n), {v: sum(a[1] == v for a in L) for v in 'ACD'})
asyncio.run(main())
