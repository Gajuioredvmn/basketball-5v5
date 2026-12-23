# 放大看指定片段：zoom.py out.jpg 名稱:起秒:迄秒 ...（每列 12 格）
import sys, warnings; warnings.filterwarnings('ignore'); import cv2, numpy as np; from cat import fig; from events import *
R = []; W = 12; w, h, s = 150, 214, 108
for a in sys.argv[2:]:
    n, t0, t1 = a.split(':'); c = cmu(n); P = fkD(c.D, c.hips); fr = np.linspace(float(t0) * c.fps, min(len(P) - 1, float(t1) * c.fps), W).round().astype(int); hd = np.median(np.unwrap(heading(c.D))[fr]); row = []
    for f in fr: p = P[f].copy(); p[:, 1] -= min(P[f, [BI['LFoot'], BI['RFoot'], BI['LToe'], BI['RToe']], 1].min(), .2) - .02; row.append(fig(p, c.D[f], -hd - .3, w, h, s, f'{f/c.fps:.2f}'))
    g = np.hstack(row); cv2.putText(g, a, (3, h - 4), 0, .42, (0, 0, 200), 1, cv2.LINE_AA); R.append(g)
cv2.imwrite(sys.argv[1], np.vstack(R), [cv2.IMWRITE_JPEG_QUALITY, 85]); print(len(R))
