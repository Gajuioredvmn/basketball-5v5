# 生成動作的關鍵時間：離地、最高點、落地、雙手合球區間、手的最高點與速度
from t2m import *; from events import palm
import sys
def info(k):
    c, cal = load_t2(k); o = clean(c, cal, fps=60, minc=6); P = fkD(o.D, o.hips); pl, pr = palm(o, 'L', P), palm(o, 'R', P); n = len(o.D); hd = np.unwrap(heading(o.D)); K = o.K; h = o.hips[:, 1]; dist = np.linalg.norm(pl - pr, axis=1)
    air = runs(~(K[:, 0] | K[:, 1])); air = [(int(a), int(b)) for a, b in air if b - a > 8]; m = max(air, key=lambda q: h[q[0]:q[1]].max() - (h[q[0]] + h[min(q[1], n - 1)]) / 2) if air else None
    tog = [(int(a), int(b)) for a, b in runs(dist < .34) if b - a > 5]; vr = np.linalg.norm(np.gradient(gf(pr, 1.5, axis=0), axis=0), axis=1) * 60; vl = np.linalg.norm(np.gradient(gf(pl, 1.5, axis=0), axis=0), axis=1) * 60
    f = lambda i: f"{i}:R({pr[i, 1]:.2f}) L({pl[i, 1]:.2f}) d{dist[i]:.2f} yaw{np.degrees(hd[i]):.0f}"
    print(f'== {k} n={n} air={air} main={m} apex={int(h[m[0]:m[1]].argmax() + m[0]) if m else None} hipmax={h.max():.2f} together={tog} Rtop={int(pr[:, 1].argmax())}({pr[:, 1].max():.2f}) Ltop={int(pl[:, 1].argmax())}({pl[:, 1].max():.2f})')
    if m:
        a, b = m; rows = []
        for i in range(max(0, a - 30), min(n, b + 16), 4): rows.append(f(i) + f" v{vr[i]:.1f}")
        print('   ' + '\n   '.join(' | '.join(rows[j:j + 4]) for j in range(0, len(rows), 4)))
    return o, P, pl, pr, hd
if __name__ == '__main__':
    for k in sys.argv[1:]: info(k)
