# 自動把真人動作切成一段一段的手勢：兩手都放下來的時刻當切點；印出每段長度、手抬多高、有沒有走動，並畫成一列 11 格
import sys, warnings; warnings.filterwarnings('ignore'); import cv2, numpy as np; from cat import fig; from events import *
def split(n, lo=.9, hi=6.5, low=.12, quiet=False):
    c = cmu(n); st = max(1, round(c.fps / 30)); D = c.D[::st]; H = c.hips[::st]; P = fkD(D, H); N = len(P); hip = P[:, 0, 1]; h = np.stack([P[:, BI[s + 'Hand'], 1] - hip for s in 'LR'], 1); v = np.stack([np.linalg.norm(np.gradient(gf(P[:, BI[s + 'Hand']] - P[:, 0], 1.5, axis=0), axis=0), axis=1) * 30 for s in 'LR'], 1)
    rest = ((h < low) & (v < .55)).all(1); cuts = []; i = 0
    while i < N:
        if rest[i]:
            j = i
            while j + 1 < N and rest[j + 1]: j += 1
            cuts.append((i, j)); i = j + 1
        else: i += 1
    out = []
    for (a0, a1), (b0, b1) in zip(cuts, cuts[1:]):
        a, b = max(a0, a1 - 4), min(b1, b0 + 4); T = (b - a) / 30
        if T < lo or T > hi: 
            if T > hi and not quiet: print(n, 'long', round(a / 30, 1), round(b / 30, 1))
            continue
        rise = h[a:b + 1].max(0); 
        if rise.max() < .20: continue
        mvd = np.linalg.norm(H[a:b + 1][:, [0, 2]] - H[a, [0, 2]], axis=1).max(); f = np.stack([P[a:b + 1, BI[s + 'Foot']] for s in 'LR'], 1); step = np.linalg.norm(f[:, :, [0, 2]] - f[0][:, [0, 2]], axis=2).max(); out.append((n, a / 30, b / 30, rise[0], rise[1], mvd, step))
    return out, D, H, P
if __name__ == '__main__':
    R = []; W = 11; q = 0
    for n in sys.argv[2:]:
        S, D, H, P = split(n)
        for _, a, b, l, r, m, s in S:
            fr = np.linspace(a * 30, b * 30, W).round().astype(int); hd = np.median(np.unwrap(heading(D[fr]))); row = []
            for f in fr: p = P[f].copy(); p[:, 1] -= min(P[f, [BI['LFoot'], BI['RFoot'], BI['LToe'], BI['RToe']], 1].min(), .2) - .02; row.append(fig(p, D[f], -hd - .3, 84, 140, 70))
            g = np.hstack(row); cv2.putText(g, f'{n} {a:.1f}-{b:.1f}', (3, 11), 0, .36, (0, 0, 200), 1, cv2.LINE_AA); cv2.putText(g, 'still' if s < .16 else f'step {s:.1f}', (3, 136), 0, .33, (0, 120, 0) if s < .16 else (160, 60, 0), 1, cv2.LINE_AA); R.append(g); q += 1
    if len(R) % 2: R.append(np.full_like(R[0], 255))
    k = len(R) // 2; G = np.vstack([np.hstack([R[2 * i], np.full((140, 6, 3), 0, np.uint8), R[2 * i + 1]]) for i in range(k)]); cv2.imwrite(sys.argv[1], G, [cv2.IMWRITE_JPEG_QUALITY, 85]); print(q, G.shape)
