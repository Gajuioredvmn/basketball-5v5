# 看 CMU 原始片段：python3 cv.py out.png 名稱:起:迄:間隔(60fps) ...
import sys, cv2; from clean import *; from viz import strip
rows = []
for a in sys.argv[2:]:
    n, x, y, s = (a.split(':') + ['0', '99999', '8'])[:4] if a.count(':') else (a, '0', '99999', '8'); c = cmu(n); L = len(c.D); fr = list(range(int(x), min(int(y), L), int(s))); print(n, L, round(L / 60, 1))
    for v in ('side', 'front'): g = strip(c, fr, view=v, scale=88, w=112, h=200, cols=16); cv2.putText(g, n + ' ' + v, (4, 194), 0, .4, (0, 0, 200), 1, cv2.LINE_AA); rows.append(g)
w = max(r.shape[1] for r in rows); cv2.imwrite(sys.argv[1], np.vstack([np.pad(r, ((0, 4), (0, w - r.shape[1]), (0, 0)), constant_values=255) for r in rows]))
