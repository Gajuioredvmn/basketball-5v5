# 原始素材（CMU／生成）火柴人：python3 rawsheet.py out.png 名稱:起:迄:間隔 ...
import sys, cv2; from events import *; from t2m import load_t2; from sheet import rows
R = []
for a in sys.argv[2:]:
    n, x, y, st = (a.split(':') + ['', '', ''])[:4]; t2 = os.path.exists(f'{EXT}/t2m/{n}.npz'); c, cal = load_t2(n) if t2 else (cmu(n), cal_of(n)); o = clean(c, cal, fps=60); L = len(o.D); x, y, st = int(x or 0), int(y or L), int(st or 0) or max(1, L // 32); fr = list(range(x, min(y, L), st)); P = o.hips; v = np.linalg.norm(np.gradient(gf(P[:, [0, 2]], 3, axis=0), axis=0), axis=1) * 60; print(n, L, 'speed', [round(float(v[f]), 1) for f in fr][:40], 'hipY', [round(float(P[f, 1]), 2) for f in fr][:40])
    for i in range(0, len(fr), 16): q = fr[i:i + 16]; q += [q[-1]] * (16 - len(q)); R += rows(o, q, n)
cv2.imwrite(sys.argv[1], np.vstack(R))
