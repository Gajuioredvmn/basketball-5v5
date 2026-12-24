# 只重做介面／開場介紹的站姿（ui.py）：python3 redoui.py [write]   其他沿用 /tmp/all2.pkl
import sys, pickle, time; sys.path.insert(0, '/home/claude/work/mo'); import build_db, sig, ui
t = time.time(); ALL = build_db.ALL; ALL[:] = pickle.load(open('/tmp/all2.pkl', 'rb')); n0 = len(ALL); names = {q['name']: i for i, q in enumerate(ALL)}
ui.build(ALL); new = ALL[n0:]; del ALL[n0:]; k = 0
for q in new:
    if q['name'] in names: ALL[names[q['name']]] = q; k += 1
    else: names[q['name']] = len(ALL); ALL.append(q); print('新增', q['name'])
print('換掉', k, '段'); pickle.dump(ALL, open('/tmp/all2.pkl', 'wb')); 'write' in sys.argv and (build_db.extra(), build_db.write()); print(round(time.time() - t, 1), '秒')
