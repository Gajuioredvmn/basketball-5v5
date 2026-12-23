# 水墨筆觸圖集（自己用程式模擬毛筆：一根根筆毛、墨越寫越乾、紙的纖維）→ assets/ink.webp（1024×1024 灰階，越黑＝墨越濃）
# 版面：左上 圓相（一筆畫圓）、右上 潑墨暈染、中間三條長筆觸（濕→乾）、最下面四團濺墨
import numpy as np, cv2, sys
from scipy.ndimage import gaussian_filter, map_coordinates
rng = np.random.default_rng(11); S = 2   # 兩倍大畫完再縮小
def vn(h, w, sy, sx, seed):   # 拉長的平滑雜訊（sy／sx＝格子數）
    r = np.random.default_rng(seed); g = r.random((int(sy) + 4, int(sx) + 4)).astype('f4'); y = np.linspace(1, sy + 1, h, dtype='f4'); x = np.linspace(1, sx + 1, w, dtype='f4'); return cv2.remap(g, np.tile(x, (h, 1)), np.tile(y[:, None], (1, w)), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
def rank(a): o = np.empty(a.size, 'f4'); o[np.argsort(a, None)] = np.linspace(0, 1, a.size, dtype='f4'); return o.reshape(a.shape)
def grain(h, w, seed): r = np.random.default_rng(seed); a = gaussian_filter(r.standard_normal((h, w)).astype('f4'), 1.1 * S); b = gaussian_filter(r.standard_normal((h, w)).astype('f4'), (.7 * S, 3.2 * S)); return rank(a / a.std() + .8 * b / b.std())
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def stroke(h, w, seed, load, wid, nb=70, soft=.10, splash=.0):   # u＝筆的方向（0→1）、v＝筆寬（−1→1）；load(u) 墨量、wid(u) 筆寬
    u = np.linspace(0, 1, w, dtype='f4')[None]; v = np.linspace(-1, 1, h, dtype='f4')[:, None]; b = vn(h, w, nb, 2.2, seed); c = vn(h, w, nb * 1.7, 13, seed + 1); lo = vn(h, w, 7, 5, seed + 2); n = rank(.52 * rank(b) + .24 * rank(c) + .20 * grain(h, w, seed + 3) + .16 * lo); W = wid(u) * (1 + .10 * (vn(h, w, 2, 26, seed + 4) - .5) + .05 * (vn(h, w, 3, 90, seed + 5) - .5)); a = np.abs(v) / np.maximum(W, 1e-3)
    ed = 1 - ss(.80, 1.02, a + .10 * (vn(h, w, nb, 9, seed + 6) - .5)); cov = load(u) * (1 + .16 * ss(.55, .85, a)) ; ink = ss(-soft, soft, cov - n) * ed * (.80 + .20 * vn(h, w, 9, 14, seed + 7)); st = ss(0, .012, u + .02 * (vn(h, w, 9, 3, seed + 8) - .5)); return np.clip(ink * st, 0, 1)
def ring(n, seed):   # 圓相：一筆畫一圈，尾巴飛白
    h, w = 300, 5200; T = stroke(h, w, seed, lambda u: 1.10 - .62 * u ** 1.25 - .10 * np.sin(u * 9) * u, lambda u: .62 + .30 * np.maximum(0, np.sin(np.clip(u * 1.02, 0, 1) * np.pi)) ** .7 - .25 * ss(.86, 1, u), 84); y, x = np.mgrid[0:n, 0:n].astype('f4'); y = (y - n / 2) / (n / 2); x = (x - n / 2) / (n / 2); a = (np.arctan2(y, x) + np.pi * .62) % (2 * np.pi) / (2 * np.pi); R = np.hypot(x * (1 + .03 * np.sin(a * 6.28)), y * 1.02) + .035 * a - .015 * np.sin(a * 12.6 + 1); rc, hw = .775, .195; U = a / .955; V = (R - rc) / hw; m = (U <= 1) & (np.abs(V) < 1); return np.where(m, cv2.remap(T.astype('f4'), (U * (w - 1)).astype('f4'), ((V * .5 + .5) * (h - 1)).astype('f4'), cv2.INTER_LINEAR), 0)
def splat(h, w, seed, spikes=26, core=.30, aspect=1.):
    r = np.random.default_rng(seed); K = 3; H, W = h * K // S, w * K // S; f = np.zeros((H, W), 'f4'); cx, cy = W / 2, H / 2; R = min(W, H) / 2; th = np.linspace(0, 2 * np.pi, 720, endpoint=False); rad = np.ones(720) * core
    for k in range(3, 9): rad += core * .20 / k ** .6 * np.sin(k * th + r.uniform(0, 6.28)) * r.uniform(.4, 1)
    for _ in range(spikes): t0 = r.uniform(0, 2 * np.pi); wd = r.uniform(.022, .075); ln = r.gamma(2.0, .11) * (1 + .4 * np.cos(t0 - .6)); d = (th - t0 + np.pi) % (2 * np.pi) - np.pi; rad += ln * np.exp(-(np.abs(d) / wd) ** 1.35)
    rad = np.clip(rad, 0, .93); cv2.fillPoly(f, [np.stack([cx + np.cos(th) * rad * R * aspect, cy + np.sin(th) * rad * R], -1).round().astype(np.int32)], 1., cv2.LINE_AA)
    for _ in range(150): t0 = r.uniform(0, 2 * np.pi); d = .30 + r.gamma(2.2, .15); q = min(9., max(.6, r.pareto(1.9) * 1.6 * K / S + .8)) * (1.35 - min(1, d)); ax = 1 + r.random() * 1.6; d = min(d, .95); cv2.ellipse(f, (int(cx + np.cos(t0) * d * R * aspect), int(cy + np.sin(t0) * d * R)), (max(1, int(q * ax)), max(1, int(q))), np.degrees(t0), 0, 360, 1., -1, cv2.LINE_AA)
    f = gaussian_filter(f, 1.9 * K / S); f = ss(.40, .60, f + .05 * (vn(H, W, 60, 60, seed) - .5)); tone = .80 + .20 * vn(H, W, 9, 9, seed + 1); f = cv2.resize(f * tone, (w, h), interpolation=cv2.INTER_AREA); return f
def wash(n, seed):   # 淡墨暈開：裡面有濃有淡、邊緣一圈比較深
    y, x = np.mgrid[0:n, 0:n].astype('f4'); y = y / n * 2 - 1; x = x / n * 2 - 1; o = np.zeros((n, n), 'f4')
    for k in range(4):
        wx = sum((vn(n, n, 3 * 2 ** i, 3 * 2 ** i, seed + 20 * k + i) - .5) / 1.7 ** i for i in range(6)); wy = sum((vn(n, n, 3 * 2 ** i, 3 * 2 ** i, seed + 20 * k + 9 + i) - .5) / 1.7 ** i for i in range(6)); c = rng.uniform(-.20, .20, 2); R = np.hypot((x - c[0]) * rng.uniform(.95, 1.35) + wx * .55, (y - c[1]) * rng.uniform(1., 1.5) + wy * .55); e = rng.uniform(.46, .66); body = 1 - ss(e - .015, e + .012, R); inn = .30 + .45 * ss(-.4, .5, wx + wy) ; rim = np.exp(-((R - e + .012) / .016) ** 2) * .55 * ss(-.3, .3, wy); o = 1 - (1 - o) * (1 - np.clip(body * inn + rim * body, 0, 1) * .62)
    o *= 1 - ss(.86, 1.0, np.maximum(np.abs(x), np.abs(y))); return np.clip(o * (.90 + .10 * grain(n, n, seed + 99)), 0, 1)
A = np.zeros((1024 * S, 1024 * S), 'f4'); put = lambda x, y, im: A.__setitem__((slice(y * S, y * S + im.shape[0]), slice(x * S, x * S + im.shape[1])), im)
put(0, 0, ring(512 * S, 5)); put(512, 0, wash(512 * S, 31)); H = 96 * S; W = 1024 * S
put(0, 512, stroke(H, W, 41, lambda u: 1.16 - 1.02 * u ** 1.1, lambda u: .92 - .20 * ss(.0, .05, .05 - u) - .10 * u, 58)); put(0, 608, stroke(H, W, 52, lambda u: .80 - .62 * u ** .9 + .10 * np.sin(u * 15), lambda u: .93 - .06 * np.sin(u * 5), 46)); put(0, 704, stroke(H, W, 63, lambda u: 1.12 - .80 * u ** 2.2, lambda u: (.55 + .42 * np.maximum(0, np.sin(np.clip(u * .92 + .10, 0, 1) * np.pi)) ** .8) * (1 - .55 * ss(.72, 1, u)), 64))
for i, (sd, sp, co) in enumerate(((71, 30, .27), (82, 18, .20), (93, 40, .16), (104, 12, .30))): put(i * 256, 800, splat(224 * S, 256 * S, sd, sp, co, 1.1))
im = cv2.resize(A, (1024, 1024), interpolation=cv2.INTER_AREA); g = np.clip(255 * (1 - im), 0, 255).astype('u1'); cv2.imwrite('/home/claude/work/ink/ink.png', g); cv2.imwrite('/home/claude/work/game/assets/ink.webp', g, [cv2.IMWRITE_WEBP_QUALITY, 62]); import os; print(os.path.getsize('/home/claude/work/game/assets/ink.webp') // 1024, 'KB')
