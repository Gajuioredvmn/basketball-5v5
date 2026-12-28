# 手腕彎幾度：wristchk.py 名稱開頭…（從 /tmp/all2.pkl）；超過 60 度列出來
import sys, pickle, numpy as np; sys.path.insert(0, '/home/claude/work/mo'); from mo import *
ALL = pickle.load(open('/tmp/all2.pkl', 'rb'))
for e in ALL:
    if not any(e['name'].startswith(a) for a in sys.argv[1:]): continue
    c = e['c']; P = fkD(c.D, c.hips); E = ends(c.D, P); o = []
    for s in 'LR':
        f = P[:, BI[s + 'Hand']] - P[:, BI[s + 'ForeArm']]; k = [x for x in E if x.startswith(s) and 'and' in x][0]; h = E[k] - P[:, BI[s + 'Hand']]
        a = np.degrees(np.arccos(np.clip((f * h).sum(1) / np.linalg.norm(f, axis=1) / np.linalg.norm(h, axis=1), -1, 1))); o.append(a)
    m = [x.max() for x in o]; print(e['name'], [round(x) for x in m], '←' if max(m) > 60 else '', [int(x.argmax()) for x in o] if max(m) > 60 else '')
