# 播報排程測試：跑一段比賽，列出每句開始時間、誰講、講多久   python3 cast.py <秒數> [每節秒數]
from play import *; import json
async def main():
    sec = int(sys.argv[1]) if len(sys.argv) > 1 else 120; q = int(sys.argv[2]) if len(sys.argv) > 2 else 60
    async with G(q=f'{"auto&" if len(sys.argv) > 3 else ""}manual&fast&pr=.5&norender&botinput&q={q}', size=(844, 390)) as g:
        await g.ev('(q)=>{const g=__g;window.__cast=[];window.__log=[];g.S.qlen=q;g.newGame();}', q); tt = 0; ph = []
        for i in range(sec * 2):
            r = await g.ev('()=>{const g=__g;try{g.tick(30);}catch(e){return "ERR "+(e.stack||e)}return g.S.phase}');
            if str(r).startswith('ERR'): print(r[:900]); break
            if r == 'break': await g.ev('document.getElementById("brkBtn").click()')
        L = await g.ev('window.__cast'); J = await g.ev('window.__log'); tot = 0
        json.dump(L, open('/tmp/cast.json', 'w'))
        for a, t in zip(L, [x for x in J if '[' in x]): print('%6.1f %4.1f  %s' % (a[0], a[3], t.split(' ', 1)[1])); tot += a[3]
        print('句數', len(L), '講話比例 %.0f%%' % (100 * tot / max(1, L[-1][0])))
asyncio.run(main())
