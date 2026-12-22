# 火柴人連續圖：檢查動作片段
import cv2, sys; from mo import *
SEG = [(k, p) for k, p in enumerate(PARENT) if p >= 0]
COL = lambda b: (60, 60, 220) if b[0] == 'R' and b[1].isupper() else (200, 120, 30) if b[0] == 'L' and b[1].isupper() else (40, 40, 40)
def draw(img, P, E, cam, ball=None, f=0):
    def pj(v): return cam(v)
    for k, p in SEG: a, b = pj(P[k]), pj(P[p]); cv2.line(img, a, b, COL(BONES[k]), 2, cv2.LINE_AA)
    for k, v in E.items(): cv2.line(img, pj(P[BI[k]]), pj(v), COL(k), 2, cv2.LINE_AA)
    if ball is not None: r = abs(cam(ball + np.array([0, .12, 0]))[1] - cam(ball)[1]); cv2.circle(img, pj(ball), max(3, r), (0, 120, 240), 2, cv2.LINE_AA)
def strip(c, frames, path=None, view='side', scale=110, w=150, h=250, cols=12, follow=True):
    P = fkD(c.D, c.hips); E = ends(c.D, P); ims = []
    hd = heading(c.D)
    base = np.unwrap(hd)[len(hd) // 2] if view in ('side', 'front') else 0
    for f in frames:
        img = np.full((h, w, 3), 245, np.uint8); o = P[f, 0]
        ang = base + (np.pi / 2 if view == 'side' else 0)   # side：從角色右側看
        rx = np.array([np.cos(ang), 0, -np.sin(ang)])
        cam = lambda v: (int(w / 2 + np.dot(v - o, rx) * scale), int(h - 18 - v[1] * scale))
        cv2.line(img, (0, h - 18), (w, h - 18), (180, 180, 180), 1)
        draw(img, P[f], {k: v[f] for k, v in E.items()}, cam, None if c.ball is None else c.ball[f]); cv2.putText(img, str(f), (3, 12), 0, .4, (0, 0, 0), 1, cv2.LINE_AA); ims.append(img)
    while len(ims) % cols: ims.append(np.full((h, w, 3), 255, np.uint8))
    G = np.vstack([np.hstack(ims[i:i + cols]) for i in range(0, len(ims), cols)])
    if path: cv2.imwrite(path, G)
    return G
