# 快速重做幾段動作：python3 redo.py gt1 gt2 …（actions.py 的片段；其他沿用 /tmp/all2.pkl），手勢（gest／real）每次都會重做
import sys, pickle, time; sys.path.insert(0, '/home/claude/work/mo'); import build_db, actions
from events import *
t = time.time(); ALL = build_db.ALL; names = sys.argv[1:]; ALL[:] = pickle.load(open('/tmp/all2.pkl', 'rb'))
if names:
    old = {n: next(i for i, q in enumerate(ALL) if q['name'] == n) for n in names if any(q['name'] == n for q in ALL)}; k = len(ALL); actions.ONLY = set(names); actions.build(build_db.add, cmu, cal_of, build_db.sm, build_db.smcal); new = ALL[k:]; del ALL[k:]
    for e in new:
        print(e['name'], e['info'], len(e['c'].D))
        if e['name'] in old: ALL[old[e['name']]] = e
        else: ALL.append(e)   # 新增的片段接在最後
    pickle.dump(ALL, open('/tmp/all2.pkl', 'wb'))
build_db.extra(); build_db.write(); print(round(time.time() - t, 1), '秒')
