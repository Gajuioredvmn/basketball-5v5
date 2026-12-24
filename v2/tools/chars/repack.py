# 重新排貼圖：臉放大、布料縮小，1024 貼圖也看得清楚臉
from tex import *
def charts(c):
    idx = c['idx'].reshape(-1, 3).astype(int); n = len(c['pos']); par = np.arange(n)
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    e = np.vstack([idx[:, [0, 1]], idx[:, [1, 2]]]); _, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), directed=False); return lab, idx
def skyline(rects, W):
    # rects: [(w,h)]，回傳左上角位置與總高度
    sky = [(0, 0, W)]; pos = [None] * len(rects); H = 0
    for i in sorted(range(len(rects)), key=lambda i: (-rects[i][1], -rects[i][0])):
        w, h = rects[i]; best = None
        for k in range(len(sky)):
            x = sky[k][0]; 
            if x + w > W: break
            y = 0; j = k; r = w
            while r > 0 and j < len(sky): y = max(y, sky[j][1]); r -= sky[j][2] - (0 if j > k else 0); j += 1
            if best is None or y + h < best[0] or (y + h == best[0] and x < best[1]): best = (y + h, x, y)
        if best is None: return None, 1e9
        _, x, y = best; pos[i] = (x, y); H = max(H, y + h); ns = []
        for (sx, sy, sw) in sky:
            if sx + sw <= x or sx >= x + w: ns.append((sx, sy, sw)); continue
            if sx < x: ns.append((sx, sy, x - sx))
            if sx + sw > x + w: ns.append((x + w, sy, sx + sw - x - w))
        ns.append((x, y + h, w)); ns.sort(); mg = [ns[0]]
        for q in ns[1:]:
            if q[1] == mg[-1][1] and mg[-1][0] + mg[-1][2] == q[0]: mg[-1] = (mg[-1][0], q[1], mg[-1][2] + q[2])
            else: mg.append(q)
        sky = mg
    return pos, H
def repack(c, S=1024, src=2048, face=2.3, pad=3):
    lab, idx = charts(c); nc = lab.max() + 1; P, XW, H = c['pos'], c['XW'], c['pos'][:, 1].max(); uv = c['uv'].astype(float); W = lambda *b: XW[:, [XI[x] for x in b]].sum(1); hd = W('Head'); hand = W('LHand', 'RHand') + XW[:, 24:].sum(1)
    mk = c['torm'][..., 2]; h0 = mk.shape[0]; vm = mk[np.clip((uv[:, 1] * h0).astype(int), 0, h0 - 1), np.clip((uv[:, 0] * h0).astype(int), 0, h0 - 1)] > 60
    cnt = np.bincount(lab, minlength=nc).astype(float); av = lambda a: np.bincount(lab, a, minlength=nc) / cnt; f = np.full(nc, .85); ah, an, ac, ay, az = av(hd), av(hand), av(vm.astype(float)), av(P[:, 1]), av(c['nor'][:, 2])
    f = np.where(ac > .5, .5, f); f = np.where(an > .5, 1.15, f); f = np.where(ay < .085 * H, .62, f); f = np.where((ay < .2 * H) & (ay >= .085 * H), .7, f); f = np.where(ah > .5, np.where((az > -.25) & (ay < .965 * H), face, 1.35), f)
    mn = np.full((nc, 2), 9.0); mx = np.full((nc, 2), -9.0); np.minimum.at(mn, lab, uv); np.maximum.at(mx, lab, uv); sz = (mx - mn) * f[:, None]
    FX = 26; fix = (np.bincount(lab, (c['pk'] > 0).astype(float), minlength=nc) / cnt > .5) if 'pk' in c else np.zeros(nc, bool)     # 腋下補的面用的色塊：不管原本多小，排進新貼圖時固定 26 像素見方（太小會跟隔壁的顏色混在一起）
    lo, hi = .2, 2.5
    for _ in range(18):
        g = (lo + hi) / 2; R = [((FX if fx else int(np.ceil(w * g * S))) + 2 * pad, (FX if fx else int(np.ceil(h * g * S))) + 2 * pad) for (w, h), fx in zip(sz, fix)]; pos, hh = skyline(R, S); 
        if hh <= S: lo = g; best = (g, pos)
        else: hi = g
    g, pos = best; o = np.array(pos, float) + pad; sc = np.where(fix[:, None], (FX - 1) / S / np.maximum(mx - mn, 1e-9), (f * g)[:, None]); nuv = (uv - mn[lab]) * sc[lab] + (o[lab] + np.where(fix, .5, 0)[lab][:, None]) / S
    c2 = dict(c); c2['uv'] = nuv.astype(np.float32); M, cov = raster(c2, uv.astype(np.float32), S); ok = cov > 0
    return c2, M, ok, g, nc
def remap(img, M, ok, S):
    h, w = img.shape[:2]; k = max(1, int(round(h / S / 1.0)))
    r = cv2.remap(img, (M[..., 0] * w - .5).astype(np.float32), (M[..., 1] * h - .5).astype(np.float32), cv2.INTER_LINEAR if img.ndim == 3 else cv2.INTER_NEAREST, borderMode=cv2.BORDER_REPLICATE); return fillnear(r, ok)
def full(n, S=1024, uniform=True, face=2.3, nofing=False):
    c = textures(finish(build(n, False, nofing)), 2048, uniform); c2, M, ok, g, nc = repack(c, S, face=face); b = cv2.GaussianBlur(c['tbase'], (0, 0), .55)
    c2['tbase'] = remap(b, M, ok, S); tm = remap(c['torm'], M, ok, S).astype(np.float32); tm[..., 0] = cv2.GaussianBlur(tm[..., 0], (0, 0), .6); c2['torm'] = tm.clip(0, 255).astype(np.uint8); nn = remap(c['tnorm'], M, ok, S).astype(np.float32) / 127.5 - 1; nn /= np.maximum(np.linalg.norm(nn, axis=2, keepdims=True), 1e-6); c2['tnorm'] = ((nn + 1) * 127.5).clip(0, 255).astype(np.uint8)
    print(n, 'charts', nc, 'scale', round(g, 2), 'fill', round(ok.mean(), 2)); return c2
if __name__ == '__main__':
    c = full(sys.argv[1]); cv2.imwrite('/tmp/t_all.jpg', np.hstack([c['tbase'], cv2.cvtColor(c['torm'][..., 2], cv2.COLOR_GRAY2BGR)]))
