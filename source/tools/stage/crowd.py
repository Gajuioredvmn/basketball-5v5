# 綠幕去背 → 每個人切開 → 排成圖集（坐姿 32 格、站姿 24 格）
import cv2, numpy as np, json
from scipy.ndimage import label
S = '/home/claude/ext/meshywork/img/'; W, H = 2048, 1024; CW, CH, SW, SH = 128, 208, 170, 304
def key(n):
    im = cv2.imread(S + n + '.png').astype(np.float32) / 255; b, g, r = im[..., 0], im[..., 1], im[..., 2]
    bg = np.median(im[:40].reshape(-1, 3), 0); d = g - np.maximum(r, b); d0 = bg[1] - max(bg[0], bg[2]); a = 1 - np.clip((d - .10 * d0) / (.62 * d0), 0, 1); a = np.clip((a - .08) / .86, 0, 1)
    lim = np.maximum(r, b) * 1.0 + .015; g2 = np.minimum(g, lim); f = np.stack([b, g2, r], -1); aa = np.maximum(a, .05)[..., None]; f = np.where(a[..., None] > .05, np.clip((f - (1 - aa) * np.minimum(bg, bg * [1, 0, 1] + [0, max(bg[0], bg[2]), 0])) / aa, 0, 1), f)
    return f, a
def people(n, minh=120):
    f, a = key(n); m = cv2.morphologyEx((a > .35).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)); lb, k = label(m); out = []
    for i in range(1, k + 1):
        ys, xs = np.where(lb == i)
        if ys.max() - ys.min() < minh: continue
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1; al = np.where(cv2.dilate((lb[y0:y1, x0:x1] == i).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0, a[y0:y1, x0:x1], 0); out.append((x0, y0, f[y0:y1, x0:x1], al))
    return out
def bleed(f, a):   # 透明處填上邊緣顏色，縮小時不會有綠邊
    c = f * a[..., None]; w = a.copy(); out = f.copy(); done = a > .6
    for r in (3, 7, 15, 31, 63): k = (r, r); cc = cv2.blur(c, k); ww = cv2.blur(w, k); nw = (~done) & (ww > .02); out[nw] = (cc / np.maximum(ww, 1e-4)[..., None])[nw]; done |= nw
    return out
A = np.zeros((H, W, 4), np.float32); meta = dict(sit=[], up=[], off=[], cam=[])
def put(f, a, x, y, w, h, ppm, head, kind):   # ppm：目標每公尺像素；head：人物實際高度（公尺）
    s = ppm * head / f.shape[0]; nw, nh = int(round(f.shape[1] * s)), int(round(f.shape[0] * s)); f2 = cv2.resize(f * a[..., None], (nw, nh), interpolation=cv2.INTER_AREA); a2 = cv2.resize(a, (nw, nh), interpolation=cv2.INTER_AREA); f2 = f2 / np.maximum(a2, 1e-3)[..., None]
    if nw > w - 4: c = (nw - (w - 4)) // 2; f2, a2 = f2[:, c:c + w - 4], a2[:, c:c + w - 4]; nw = w - 4
    if nh > h - 3: f2, a2 = f2[:h - 3], a2[:h - 3]; nh = h - 3   # 太高只留上半身
    cell = np.zeros((h, w, 3), np.float32); al = np.zeros((h, w), np.float32); ox, oy = (w - nw) // 2, h - nh - (0 if nh >= h - 3 else 1); cell[oy:oy + nh, ox:ox + nw] = f2; al[oy:oy + nh, ox:ox + nw] = a2; A[y:y + h, x:x + w, :3] = np.clip(bleed(cell, al), 0, 1); A[y:y + h, x:x + w, 3] = al; meta[kind].append([x, y, w, h, round(nh / ppm, 3)])
rng = np.random.default_rng(4); sit = []
for n in ('cw1', 'cw2', 'cw3'): p = people(n); print(n, len(p), [q[2].shape[:2] for q in p]); mh = np.median([q[2].shape[0] for q in p]); p = [z for q in p for z in ([(q[0], q[1], q[2][:, :136], q[3][:, :136]), (q[0] + 136, q[1], q[2][:, 136:], q[3][:, 136:])] if q[2].shape[1] > 250 else [q])]; sit += [(q, q[2].shape[0] / mh) for q in p]
ups = []
for n in ('cw4', 'cw5', 'cw6'): p = people(n, 200); print(n, len(p), [q[2].shape[:2] for q in p]); ups += [(n, q) for q in p if q[2].shape[1] < 230]
st = people('cw7', 150); print('cw7', [(q[0], q[1], q[2].shape[:2]) for q in st])
for i, (q, r) in enumerate(sit[:24]): put(q[2], q[3], (i % 16) * CW, (i // 16) * CH, CW, CH, 158, 1.28 * r, 'sit')
k = 24
for q in [q for q in st if q[1] < 100][:4]: put(q[2][:348], q[3][:348], (k % 16) * CW, (k // 16) * CH, CW, CH, 158, .80, 'off'); k += 1
for q in [q for q in st if q[1] > 380 and q[2].shape[0] > 200][:4]: put(q[2], q[3], (k % 16) * CW, (k // 16) * CH, CW, CH, 158, 1.0, 'cam'); k += 1
ref = dict(cw4=None, cw5=None, cw6=None); body = dict(cw4=1376 / 1376, cw5=1, cw6=1)
hts = {n: np.median([q[2].shape[0] for m, q in ups if m == n]) for n in ('cw4', 'cw5', 'cw6')}; real = dict(cw4=1.86, cw5=1.74, cw6=1.78)
for i, (n, q) in enumerate(ups[:24]): put(q[2], q[3], (i % 12) * SW, 2 * CH + (i // 12) * SH, SW, SH, 168, real[n] * q[2].shape[0] / hts[n], 'up')
o = (A * 255).round().astype(np.uint8); cv2.imwrite('crowd.png', o); cv2.imwrite('/home/claude/work/game/assets/st_crowd.webp', o, [cv2.IMWRITE_WEBP_QUALITY, 82]); json.dump(meta, open('/home/claude/work/stage/crowd.json', 'w')); import os; print({k: len(v) for k, v in meta.items()}, os.path.getsize('/home/claude/work/game/assets/st_crowd.webp') // 1024, 'KB')
v = o[..., :3] * (o[..., 3:] / 255.0) + np.array([70, 60, 50]) * (1 - o[..., 3:] / 255.0); cv2.imwrite('/tmp/crowd.jpg', v)
