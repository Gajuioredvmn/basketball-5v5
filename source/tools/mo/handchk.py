# 每段有球的動作：兩隻手都握著球時，兩個手掌有沒有分在球的兩側（合掌＝擠在同一邊）、手掌離球面多遠
import pickle, numpy as np, sys; sys.path.insert(0, '/home/claude/work/mo')
from events import *
ALL = pickle.load(open(sys.argv[1] if len(sys.argv) > 1 else '/tmp/all2.pkl', 'rb')); rows = []; tot = [0, 0, 0]
for e in ALL:
    if 'ball' not in e or e['ball'] is None: continue
    o = e['c']; ball, w = e['ball']; n = min(len(o.D), len(ball)); P = fkD(o.D[:n], o.hips[:n]); pl, pr = palm(o, 'L', P), palm(o, 'R', P); vl, vr = pl - ball[:n], pr - ball[:n]; dl, dr = np.linalg.norm(vl, axis=1), np.linalg.norm(vr, axis=1); cs = np.sum(vl * vr, 1) / (dl * dr + 1e-9); both = (w[:n, 0] > .5) & (w[:n, 1] > .5); pp = np.linalg.norm(pl - pr, axis=1)
    pray = both & (cs > .3); off = ((w[:n, 0] > .8) & (np.abs(dl - .12) > .06)) | ((w[:n, 1] > .8) & (np.abs(dr - .12) > .06)); tot[0] += both.sum(); tot[1] += pray.sum(); tot[2] += off.sum()
    if pray.sum() > 1 or off.sum() > 3: rows.append((int(pray.sum()), int(off.sum()), e['name'], int(both.sum()), n, [int(i) for i in np.where(pray)[0][:4]], round(float(pp[both].min()) if both.any() else 9, 2)))
rows.sort(reverse=True); print('兩手握球格', tot[0], '合掌格', tot[1], f'{tot[1]/max(1,tot[0]):.1%}', '手離球面格', tot[2], ' 有問題的片段', len(rows))
for r in rows[:int(sys.argv[2]) if len(sys.argv) > 2 else 40]: print('  合掌', r[0], '離球', r[1], r[2], '兩手格', r[3], '/', r[4], '例', r[5], '兩掌最近', r[6])
