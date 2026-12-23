# 只重做灌籃（sig.py 的 DUNKS／OOPS）：python3 redosig.py [代號開頭,…]   其他沿用 /tmp/all2.pkl
import sys, pickle, time; sys.path.insert(0, '/home/claude/work/mo'); import build_db, sig
t = time.time(); ALL = build_db.ALL; ALL[:] = pickle.load(open('/tmp/all2.pkl', 'rb')); n0 = len(ALL); names = {q['name']: i for i, q in enumerate(ALL)}
sig.mix(ALL); e = sig.take(ALL, 'gd2'); c = sig.Clip('gd2m', 30, e['c'].D.copy(), e['c'].hips.copy()); c.K = e['c'].K.copy(); sig.mirror(c); sig.GD2M = dict(name='gd2m', c=c, info=dict(e['info']))
for num, d in sig.DUNKS.items(): sig.dunk(ALL, d['D'][0], f'dD{num}', d['D'][1]); sig.dunk(ALL, d['E'][0], f'dE{num}', d['E'][1]); sig.dunk(ALL, d['P'][0], f'dP{num}', d['P'][1]); sig.dunk(ALL, 'gd7', f'dS{num}', d['S'])
for num, (b, S) in sig.OOPS.items(): sig.oop(ALL, b, f'dO{num}', S)
new = ALL[n0:]; del ALL[n0:]; k = 0
for q in new:
    if q['name'] in names: ALL[names[q['name']]] = q; k += 1
    else: names[q['name']] = len(ALL); ALL.append(q); print('新增', q['name'])
print('換掉', k, '段'); pickle.dump(ALL, open('/tmp/all2.pkl', 'wb')); 'write' in sys.argv and (build_db.extra(), build_db.write()); print(round(time.time() - t, 1), '秒')
