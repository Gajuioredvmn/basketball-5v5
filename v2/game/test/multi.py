# 連跑多場統計：python3 multi.py <場數> <每節秒數>   （兩個行程平行）
import sys, asyncio, json, collections; from play import *; from sim import JS
async def one(port, q, n):
    out = []
    async with G(port=port, q=f'auto&manual&fast&pr=.5&norender&q={q}', size=(600, 300)) as g:
        for k in range(n):
            r = None
            for i in range(200):
                r = json.loads(await g.ev(JS, 600))
                if r['err'] or r['ph'] == 'over': break
            r['shots'] = await g.ev('(window.__shots||[])'); out.append(r); await g.ev('window.__shots=[];window.__st=null;__g.newGame()')
            if r['err']: print('ERR', r['err']); break
    return out
async def main():
    n = int(sys.argv[1]); q = sys.argv[2]; R = await asyncio.gather(*[one(8140 + i, q, (n + 1 - i) // 2) for i in range(2)]); R = [x for r in R for x in r]
    c = collections.defaultdict(lambda: [0, 0, 0.0]); T = collections.Counter(); fk = collections.Counter(); act = collections.Counter(); ph = collections.Counter()
    for r in R:
        for x in r['shots']:
            k = 'three' if x['three'] else x['k']; c[k][0] += 1; c[k][1] += x['res'] == 'in'; c[k][2] += x['p']
        for s in r['stats']: T.update({k: v for k, v in s.items() if isinstance(v, (int, float))})
        fk.update(r.get('fk') or {}); act.update(r['act']); ph.update(r['phs'])
    tot = sum(v[0] for v in c.values()); ro = collections.defaultdict(collections.Counter); scl = collections.Counter()
    for r in R:
        for x in r['shots']: ro[x['role']][('three' if x['three'] else x['k'])] += 1; scl[int((24 - x['sc']) // 4) * 4] += 1
    print('各位置出手', {k: dict(ro[k]) for k in sorted(ro)}, '進攻第幾秒出手', dict(sorted(scl.items()))); print('比分', [r['sc'] for r in R], '每場秒數', [r['t'] for r in R]); print({k: f"{v[0]}({v[0] / tot:.0%}) 進{v[1] / v[0]:.0%} 預期{v[2] / v[0]:.0%}" for k, v in c.items()}); mm = collections.Counter((x['k'], 'three' if x['three'] else '', '沒中卻進' if x['res'] == 'in' else '該進沒進') for r in R for x in r['shots'] if x['make'] != (x['res'] == 'in')); print('判定不符', dict(mm)); print('FG%', round(T['fgm'] / T['fga'], 3), '3P%', round(T['tpm'] / max(1, T['tpa']), 3), {k: round(v / len(R), 1) for k, v in T.items()}); print('犯規', dict(fk), '時間', {k: round(v / len(R)) for k, v in ph.items()}); print('瞬移', sum(len(r['tele']) for r in R), [r['tele'][:4] for r in R if r['tele']][:5], '球離手', sum(len(r['ballgap']) for r in R)); print({k: v for k, v in act.most_common(50)})
asyncio.run(main())
