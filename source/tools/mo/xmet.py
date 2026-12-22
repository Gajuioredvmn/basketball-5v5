# 換手運球資料比較：重心、步寬、球左右移動距離、側移，挑最像真正 crossover 的
import build_db as B, pickle, os; from events import *
if not os.path.exists('/tmp/all.pkl'):
    B.write = lambda: None; B.main(); pickle.dump(B.ALL, open('/tmp/all.pkl', 'wb'))
ALL = pickle.load(open('/tmp/all.pkl', 'rb')); R = []
for e in ALL:
    if not e['ev']: continue
    o = e['c']; n = len(o.D); P = fkD(o.D, o.hips); hd = heading(o.D); vel = np.gradient(gf(o.hips[:, [0, 2]], 2, axis=0), axis=0) * 30
    for r, a, k, b in e['ev']:
        if a == b: continue
        r, k = int(round(r)), int(round(k)); 
        if r < 2 or k >= n - 2: continue
        m = (r + k) // 2; side = lambda v, f: np.cos(hd[f]) * v[0] - np.sin(hd[f]) * v[2]; fw = lambda v, f: np.sin(hd[f]) * v[0] + np.cos(hd[f]) * v[2]
        pr, pk = palm(o, a, P)[r], palm(o, b, P)[k]; w0 = max(np.linalg.norm((P[f, BI['LFoot']] - P[f, BI['RFoot']])[[0, 2]]) for f in range(max(0, r - 6), min(n, k + 6))); latw = max(abs(side(P[f, BI['LFoot']] - P[f, BI['RFoot']], f)) for f in range(max(0, r - 6), min(n, k + 6)))
        up = P[m, BI['Neck']] - P[m, 0]; lean = np.degrees(np.arctan2(np.hypot(up[0], up[2]), up[1])); h = P[max(0, r - 4):k + 4, 0, 1].min(); bl = side(pr - pk, m); v0, v1 = vel[max(0, r - 6)], vel[min(n - 1, k + 6)]; dv = np.degrees(np.arctan2(v0[0] * v1[1] - v0[1] * v1[0], v0 @ v1)); R.append((e['name'], r, a, k, b, B.ctype(e, r, a, k, b), round(h, 2), round(latw, 2), round(w0, 2), round(abs(bl), 2), round(pr[1], 2), round(pk[1], 2), round(lean), round(np.linalg.norm(v0), 1), round(np.linalg.norm(v1), 1), round(dv)))
print('名稱 出手 接球 種類 骨盆高 左右步寬 步寬 球橫移 出手高 接球高 前傾 前速 後速 轉向')
for x in sorted(R, key=lambda x: -(x[7] * 1.2 + x[9] - x[6] * 2)): print(*x)
