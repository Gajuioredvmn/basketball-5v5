import cv2, numpy as np
def plot(curves, path=None, w=900, h=220, lo=None, hi=None, marks=(), title=''):
    # curves: [(陣列, 顏色)]
    a = np.concatenate([np.asarray(c, float) for c, _ in curves]); a = a[np.isfinite(a)]; lo = a.min() if lo is None else lo; hi = a.max() if hi is None else hi
    img = np.full((h, w, 3), 255, np.uint8); n = max(len(c) for c, _ in curves)
    X = lambda i: int(30 + i / max(1, n - 1) * (w - 40)); Y = lambda v: int(h - 15 - (v - lo) / (hi - lo + 1e-9) * (h - 30))
    for g in np.linspace(lo, hi, 5): cv2.line(img, (30, Y(g)), (w - 10, Y(g)), (225, 225, 225), 1); cv2.putText(img, f'{g:.2f}', (0, Y(g) + 4), 0, .32, (90, 90, 90), 1, cv2.LINE_AA)
    for i in range(0, n, max(1, n // 20)): cv2.putText(img, str(i), (X(i) - 6, h - 3), 0, .3, (90, 90, 90), 1, cv2.LINE_AA)
    for i, col in marks: cv2.line(img, (X(i), 10), (X(i), h - 15), col, 1)
    for c, col in curves:
        pts = [(X(i), Y(v)) for i, v in enumerate(c) if np.isfinite(v)]
        for p, q in zip(pts, pts[1:]): cv2.line(img, p, q, col, 2, cv2.LINE_AA)
    cv2.putText(img, title, (36, 12), 0, .4, (0, 0, 180), 1, cv2.LINE_AA)
    if path: cv2.imwrite(path, img)
    return img
