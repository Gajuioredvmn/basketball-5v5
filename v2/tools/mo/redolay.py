# 只重做上籃（sig.py 的 LAYS）：python3 redolay.py [write]   其他沿用 /tmp/all2.pkl
import sys, pickle, time; sys.path.insert(0, '/home/claude/work/mo'); import build_db, sig
t = time.time(); ALL = build_db.ALL; ALL[:] = pickle.load(open('/tmp/all2.pkl', 'rb')); n0 = len(ALL); names = {q['name']: i for i, q in enumerate(ALL)}
sig.mix(ALL); sig.GL7M = sig.lefty_base(ALL); e = sig.take(ALL, 'gd2'); c = sig.Clip('gd2m', 30, e['c'].D.copy(), e['c'].hips.copy()); c.K = e['c'].K.copy(); sig.mirror(c); sig.GD2M = dict(name='gd2m', c=c, info=dict(e['info']))
for q, (num, L) in enumerate(sig.LAYS.items()):
    for k in 'ABC': sig.layup(ALL, *(L[k][0], f'l{k}{num}', L[k][1]))
    sig.layup(ALL, L['R'][0], f'lR{num}', L['R'][1]); L.get('F') and sig.layup(ALL, L['F'][0], f'lF{num}', L['F'][1]); sig.layup(ALL, 'gl8', f'lP{num}', dict(L['P'], carry='chest' if q % 2 else 'high'))
new = ALL[n0:]; del ALL[n0:]; k = 0
for q in new:
    if q['name'] in names: ALL[names[q['name']]] = q; k += 1
    else: names[q['name']] = len(ALL); ALL.append(q); print('新增', q['name'])
print('換掉', k, '段'); pickle.dump(ALL, open('/tmp/all2.pkl', 'wb')); print(round(time.time() - t, 1), '秒')
if 'write' in sys.argv: build_db.extra(); build_db.write()
