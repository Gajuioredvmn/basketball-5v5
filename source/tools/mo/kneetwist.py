# 膝蓋骨的朝向：大腿、小腿繞自己軸轉的角度，跟「膝蓋彎的方向」差多少
from events import *
def twist(D, hips):
    P = fkD(D, hips); out = {}
    for sd in 'LR':
        iu, il, ift = BI[sd + 'UpLeg'], BI[sd + 'Leg'], BI[sd + 'Foot']; u = P[:, il] - P[:, iu]; v = P[:, ift] - P[:, il]; c = np.cross(u, v); lu, lv = np.linalg.norm(u, axis=1), np.linalg.norm(v, axis=1); cl = np.linalg.norm(c, axis=1); s = cl / (lu * lv); cn = c / np.maximum(cl, 1e-9)[:, None]
        for k, d, l in ((iu, u, lu), (il, v, lv)):
            n = d / l[:, None]; x = qrot(D[:, k], np.broadcast_to(np.array([1., 0, 0]), (len(D), 3))); x = x - (x * n).sum(1, keepdims=True) * n; a = np.arctan2((np.cross(x, cn) * n).sum(1), (x * cn).sum(1)); out[k] = (a, s, n)
    return out
if __name__ == '__main__':
    import pickle, sys, types, despike
    A = pickle.load(open('/tmp/all2.pkl', 'rb')); rows = []; H = []
    for e in A:
        c = e['c']; T = twist(c.D, c.hips); r = []
        for k in T: a, s, n = T[k]; m = s > .35; r.append((np.degrees(np.median(np.abs(a[m]))) if m.sum() > 2 else 0, np.degrees(np.abs(a[m])).max() if m.sum() else 0)); H.append(np.degrees(a[m]))
        rows.append((max(x[0] for x in r), e['name'], [f'{x[0]:.0f}/{x[1]:.0f}' for x in r]))
    H = np.concatenate(H); print('全部 |角| 分布', np.percentile(np.abs(H), [50, 75, 90, 95, 98, 99]).round(), '超過 60 度', f'{(np.abs(H)>60).mean():.2%}')
    rows.sort(reverse=True)
    for r in rows[:40]: print(round(r[0]), r[1], r[2])
