# 快速重做上籃片段：python3 laytry.py '名稱=基底|{參數}' …  寫進 mo.bin 供拍片檢查（其他片段沿用暫存）
import sys, pickle, time; sys.path.insert(0, '/home/claude/work/mo'); import build_db, sig
t = time.time(); ALL = build_db.ALL; ALL[:] = pickle.load(open('/tmp/all.pkl', 'rb')); sig.mix(ALL)
from mo import Clip; from style import mirror
sig.GL7M = sig.lefty_base(ALL); e = sig.take(ALL, 'gd2'); c = Clip('gd2m', 30, e['c'].D.copy(), e['c'].hips.copy()); c.K = e['c'].K.copy(); mirror(c); sig.GD2M = dict(name='gd2m', c=c, info=dict(e['info']))
if '--all' in sys.argv:
    for n in [q['name'] for q in ALL if __import__('re').match(r'l[ABCRFP]\d', q['name'])]: ALL.remove(next(q for q in ALL if q['name'] == n))
    for q, (num, L) in enumerate(sig.LAYS.items()):
        for k in 'ABCRF':
            if k in L: sig.layup(ALL, L[k][0], f'l{k}{num}', L[k][1])
        sig.layup(ALL, 'gl8', f'lP{num}', dict(L['P'], carry='chest' if q % 2 else 'high'))
    pickle.dump(ALL, open('/tmp/all2.pkl', 'wb'))
for a in [a for a in sys.argv[1:] if '=' in a]:
    n, r = a.split('=', 1); b, p = r.split('|', 1); old = [q for q in ALL if q['name'] == n]; [ALL.remove(q) for q in old]; E = sig.layup(ALL, b, n, eval(p)); print(n, b, E['info'], E['x']['j'])
build_db.extra(); build_db.write(); print(round(time.time() - t, 1), '秒')
