# 瀏覽原始真人動作：每段一列，每隔幾秒一格（正面偏 20 度看）  cat.py out.jpg 間隔秒 [每列幾格] 名稱[:起秒:迄秒] ...
import sys, warnings; warnings.filterwarnings('ignore'); import cv2, numpy as np; from events import *
LK = [('Hips', 'Spine'), ('Spine', 'Chest'), ('Chest', 'UpperChest'), ('UpperChest', 'Neck'), ('Neck', 'Head')]
def fig(P, D, a, w, h, s, lab=''):
    im = np.full((h, w, 3), 255, np.uint8); c, sn = np.cos(a), np.sin(a); q = P - np.array([P[0, 0], 0, P[0, 2]]); x = c * q[:, 0] - sn * q[:, 2]; z = sn * q[:, 0] + c * q[:, 2]; X = lambda i: (int(w / 2 + x[i] * s), int(h - 12 - q[i, 1] * s)); B = BI
    seg = [('Hips', 'Neck', 7, (90, 90, 90))]
    for sd, col in (('L', (40, 40, 215)), ('R', (215, 90, 30))): seg += [(sd + 'UpLeg', sd + 'Leg', 5, col), (sd + 'Leg', sd + 'Foot', 4, col), (sd + 'Foot', sd + 'Toe', 4, col), (sd + 'Arm', sd + 'ForeArm', 5, col), (sd + 'ForeArm', sd + 'Hand', 4, col)]
    seg += [('LArm', 'RArm', 5, (90, 90, 90)), ('LUpLeg', 'RUpLeg', 5, (90, 90, 90))]; seg.sort(key=lambda k: z[B[k[0]]] + z[B[k[1]]])
    for a_, b_, t, col in seg: cv2.line(im, X(B[a_]), X(B[b_]), (255, 255, 255), t + 3, cv2.LINE_AA); cv2.line(im, X(B[a_]), X(B[b_]), col, t, cv2.LINE_AA)
    hd = P[B['Head']] + qrot(D[B['Head']][None], np.array([[0, .10, .02]]))[0]; nose = P[B['Head']] + qrot(D[B['Head']][None], np.array([[0, .07, .15]]))[0]
    def Y(v): v = v - np.array([P[0, 0], 0, P[0, 2]]); return (int(w / 2 + (c * v[0] - sn * v[2]) * s), int(h - 12 - v[1] * s))
    cv2.circle(im, Y(hd), int(.105 * s), (120, 120, 120), -1, cv2.LINE_AA); cv2.line(im, Y(hd), Y(nose), (0, 0, 0), 2, cv2.LINE_AA)
    for sd, col in (('L', (40, 40, 215)), ('R', (215, 90, 30))): ha = P[B[sd + 'Hand']]; tip = ha + qrot(D[B[sd + 'Hand']][None], np.array([[.15 if sd == 'L' else -.15, 0, 0]]))[0]; cv2.line(im, Y(ha), Y(tip), (255, 255, 255), 6, cv2.LINE_AA); cv2.line(im, Y(ha), Y(tip), (0, 140, 0), 3, cv2.LINE_AA)
    if lab: cv2.putText(im, lab, (3, 11), 0, .38, (0, 0, 0), 1, cv2.LINE_AA)
    return im
def draw(items, step, cols, out, w=88, h=150, s=76, view=.35, get=None):
    R = []
    for it in items:
        n, t0, t1 = (it.split(':') + ['', ''])[:3]; c = (get or cmu)(n); fps = c.fps; P = fkD(c.D, c.hips); hd = np.unwrap(heading(c.D)); N = len(P); a0, a1 = int(float(t0 or 0) * fps), min(N, int(float(t1) * fps)) if t1 else N; fr = list(range(a0, a1, max(1, int(step * fps)))); row = []
        for f in fr: lo = P[f, [BI['LFoot'], BI['RFoot'], BI['LToe'], BI['RToe']], 1].min(); p = P[f].copy(); p[:, 1] -= min(lo, .2) - .02; row.append(fig(p, c.D[f], -hd[f] * 0 - np.median(hd[a0:a1]) - view if True else 0, w, h, s, f'{f/fps:.1f}'))
        while len(row) % cols: row.append(np.full((h, w, 3), 235, np.uint8))
        g = np.vstack([np.hstack(row[i:i + cols]) for i in range(0, len(row), cols)]); cv2.putText(g, n + f' {N/fps:.0f}s', (4, h - 3), 0, .45, (0, 0, 200), 1, cv2.LINE_AA); cv2.line(g, (0, 0), (g.shape[1], 0), (0, 0, 0), 2); R.append(g)
    G = np.vstack(R); cv2.imwrite(out, G, [cv2.IMWRITE_JPEG_QUALITY, 88]); print(out, G.shape)
if __name__ == '__main__': draw(sys.argv[4:], float(sys.argv[2]), int(sys.argv[3]), sys.argv[1])
