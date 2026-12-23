# 領口、袖口重畫：用 3D 位置算出平滑、左右對稱的邊界，滾邊一樣寬；同時修掉貼圖接縫的雜點   python3 collar.py 來源 輸出 名稱…
from seamfix import *; from scipy.ndimage import gaussian_filter1d, median_filter
import json; BNM = 'Hips Spine Chest UpperChest Neck Head LShoulder LArm LForeArm LHand RShoulder RArm RForeArm RHand'.split(); NB_ = 60; W_ = .0185
def loop(a, s, c, lo, hi, sym, md=5, sg=1.7, cap=None):   # 每個角度找最能把皮膚（s 小）和布料（s 大）分開的位置，再抹平
    b = np.full(NB_, np.nan); g = np.linspace(lo, hi, 90); ba = (np.arange(NB_) + .5) / NB_ * 2 * np.pi - np.pi
    for i in range(NB_):
        k = np.abs((a - ba[i] + np.pi) % (2 * np.pi) - np.pi) < np.pi / NB_ * 1.7; k &= (s > lo - .04) & (s < hi + .04)
        if c[k].sum() < 10 or (~c[k]).sum() < 10: continue
        ss, cc = s[k], c[k]; cost = [(cc & (ss < x)).sum() + (~cc & (ss > x)).sum() for x in g]; mn = min(cost) + (max(3, .05 * cc.sum()) if cap else 0); b[i] = g[max(j for j, x in enumerate(cost) if x <= mn)] if cap is None else min(cap(ba[i]), g[max(j for j, x in enumerate(cost) if x <= mn)])   # 中間沒有像素的空檔算皮膚：貼著布料那一側
    ok = ~np.isnan(b)
    if ok.sum() < NB_ * .45: return None, ba
    x = np.arange(-NB_, 2 * NB_); b3 = np.tile(b, 3); o3 = ~np.isnan(b3); b = np.interp(np.arange(NB_), x[o3], b3[o3]); b = median_filter(b, md, mode='wrap'); b = b if not sym else np.maximum((b + b[::-1]) / 2, np.maximum(b, b[::-1]) - .02); return gaussian_filter1d(b, sg, mode='wrap'), ba
def at_(b, a): f = (a + np.pi) / (2 * np.pi) * NB_ - .5; i = np.floor(f).astype(int); u = f - i; return b[i % NB_] * (1 - u) + b[(i + 1) % NB_] * u
class Collar:
    def __init__(s, n, P, c):   # P 內部像素的位置、c 是不是布料
        J = json.load(open(f'/tmp/dump/{n}.json'))['jp']; j = {b: np.array(J[i]) for i, b in enumerate(BNM)}; s.k = json.load(open(f'/tmp/dump/{n}.json'))['H'] / 1.9; s.C = j['Neck']; s.sx = abs(j['LArm'][0]); s.A = {}; s.n, s.ba = None, None
        a, v, dom = s.neck(P); q = dom & (np.abs(P[:, 0]) < s.sx * .72); cap = lambda x: (.100 + .095 * max(0, np.cos(x)) ** 1.5) * s.k; s.n, s.ba = loop(a[q], v[q], c[q], -.03 * s.k, .22 * s.k, True, 3, 1.15, cap)
        for sg, b in ((1, 'L'), (-1, 'R')): u = j[b + 'ForeArm'] - j[b + 'Arm']; s.A[sg] = [j[b + 'Arm'], u / np.linalg.norm(u), None]
        s.T1, s.T0 = cKDTree(P[c]), cKDTree(P[~c])
        L = []
        for sg in (1, -1): a, v, dom = s.arm(P, sg); r, _ = loop(a[dom], v[dom], c[dom], .03 * s.k, .22 * s.k, False); L.append(r)
        if all(x is not None for x in L): m = (L[0] + L[1]) / 2; s.A[1][2] = s.A[-1][2] = m   # 左右袖口用同一條曲線
    def neck(s, P): d = P - s.C; h = np.hypot(d[:, 0], d[:, 2]); return np.arctan2(d[:, 0], d[:, 2]), h - d[:, 1] * .8, (np.linalg.norm(d, axis=1) < .30 * s.k) & (d[:, 1] > -.24 * s.k)
    def arm(s, P, sg):   # 袖口：從側面看是一圈，圈內是皮膚；越往脖子那側越是布料。垂下來的手臂不算
        A, u, _ = s.A[sg]; d = P - A; t = d @ u; rho = np.linalg.norm(d - t[:, None] * u, axis=1); y, z = d[:, 1] + .04 * s.k, d[:, 2]; return np.arctan2(z, y), np.hypot(y, z) - .8 * (P[:, 0] * sg - A[0] * sg), (np.linalg.norm(d, axis=1) < .24 * s.k) & (P[:, 0] * sg > .04 * s.k) & ~((t > .065 * s.k) & (rho < .072 * s.k))
    def apply(s, P, cl, tr):   # cl 布料、tr 滾邊（0..1）；領口與袖口附近改用平滑曲線
        cl = cl.copy(); tr = tr.copy(); w = W_ * s.k; near = np.zeros(len(P), bool); keep = np.ones(len(P), bool); ring = np.zeros(len(P)); zz = np.full(len(P), 9.); ed = lambda x, a, b: np.clip((x - a) / .0022 + .5, 0, 1) * np.clip((b - x) / .0022 + .5, 0, 1)
        if s.n is not None: a, v, dom = s.neck(P); z = v - at_(s.n, a); q = dom & (np.abs(z) < .052 * s.k) & (np.abs(P[:, 0]) < s.sx); near |= q; keep &= ~q | (z > 0); zz = np.where(q, np.minimum(zz, z), zz); ring = np.maximum(ring, np.where(q, ed(z, -.01, w * 1.12), 0)); tr[dom & (z > .04 * s.k) & (z < .11 * s.k) & (np.abs(P[:, 0]) < s.sx - .05 * s.k)] = 0   # 原本歪掉的舊滾邊拿掉
        for sg in (1, -1):
            if s.A[sg][2] is None: continue
            a, v, dom = s.arm(P, sg); z = v - at_(s.A[sg][2], a); q = dom & (np.abs(z) < .05 * s.k); near |= q; keep &= ~q | (z > 0); zz = np.where(q, np.minimum(zz, z), zz); ring = np.maximum(ring, np.where(q, ed(z, -.01, w * 1.05), 0))
        # 只准在原本的布料邊緣附近改：離布料太遠的皮膚不會變成衣服，離皮膚太遠的衣服也不會變成皮膚
        q = np.where(near)[0]; dc, _ = s.T1.query(P[q], distance_upper_bound=.05); ds, _ = s.T0.query(P[q], distance_upper_bound=.05); ko = np.where(keep[q], cl[q] | (dc < .030 * s.k), cl[q] & ~(ds < .034 * s.k)); cl[q] = ko; tr[near] = ring[near]; e = near & (cl == (zz > 0)); sd = np.where(e, np.clip(zz / .010 + .5, 0, 1), cl * 1.); tr[~cl & ~(e & (zz > -.006))] = 0; return cl, tr, near, sd, np.where(e, zz, np.where(cl, 9., -9.))
def hem(n, P, c, b):   # 褲管下緣翻起來的白邊（布料的背面與厚度）：算成滾邊，不要露出一條破破的白色
    d = json.load(open(f'/tmp/dump/{n}.json')); J = np.array(d['jp']); k = d['H'] / 1.9; hi = b.max(1); sa = (hi - b.min(1)) / np.maximum(hi, 1); o = np.zeros(len(P), bool)
    for up, ft in ((14, 16), (18, 20)):
        A, B = J[up], J[ft]; t = np.clip((A[1] - P[:, 1]) / (A[1] - B[1]), 0, 1)[:, None]; ax = A + (B - A) * t; r = np.hypot(P[:, 0] - ax[:, 0], P[:, 2] - ax[:, 2]); s = (r < .17 * k) & (P[:, 0] * A[0] > 0) & (P[:, 1] < A[1] - .12 * k) & (P[:, 1] > B[1] + .15 * k)
        if (s & c).sum() < 50: continue
        y0 = np.percentile(P[s & c][:, 1], 3); o |= s & ~c & (np.abs(P[:, 1] - y0) < .06 * k) & (r > .074 * k) & (sa < .20) & (hi > 95)
    if o.any() and c.any(): D, _ = cKDTree(P[c]).query(P[o], distance_upper_bound=.035); o[np.where(o)[0][~np.isfinite(D)]] = False
    return o
def run(n, src, out):
    V = np.fromfile(f'/tmp/dump/{n}.v', np.float32).reshape(-1, 8); I = np.fromfile(f'/tmp/dump/{n}.i', np.uint32); im = {k: cv2.imread(f'{src}/{n}_{k}.webp') for k in 'bnm'}; G = {}
    for k in 'bnm':
        if im[k].shape[0] not in G: G[im[k].shape[0]] = geom(V, I, im[k].shape[0])
    m = im['m'].copy(); g = G[m.shape[0]]; Fi = g['F'][g['inn']]; mv = m[g['inn']].astype(np.float32); c0 = mv[:, 2] > 127; hm = hem(n, Fi[:, :3], c0, cv2.resize(im['b'], (m.shape[1], m.shape[0]), interpolation=cv2.INTER_AREA)[g['inn']].astype(np.float32)); mv[hm, 0] = mv[hm, 2] = 255; c0 |= hm; m[g['inn']] = mv.astype(np.uint8); T = cKDTree(Fi); col = Collar(n, Fi[:, :3], c0)
    def lab(F):   # 任何 3D 位置：是不是布料、滾邊多少（投票＋平滑領口）
        D, J = T.query(F, k=9, distance_upper_bound=.025); w = np.where(np.isfinite(D), 1 / (D + .002), 0); jj = np.minimum(J, len(c0)); c = np.append(c0, False)[jj]; s = np.maximum(w.sum(1), 1e-9); cl = (w * c).sum(1) / s > .5; ws = w * (c == cl[:, None]); tr = (ws * np.append(mv[:, 0], 0)[jj]).sum(1) / np.maximum(ws.sum(1), 1e-9) / 255; return cl, tr, w.sum(1) > 0
    q = g['any']; F = g['F'][q]; cl, tr, val = lab(F); inn = g['inn'][q]; cur = m[q].astype(np.float32); cl = np.where(inn, cur[:, 2] > 127, cl); tr = np.where(inn, cur[:, 0] / 255, tr); cl, tr, near, sd, zz = col.apply(F[:, :3], cl, tr); new = cur.copy(); new[:, 2] = sd * 255; new[:, 0] = tr * 255
    # 粗糙度：同類的附近中位數（類別改了或在邊緣且差很多）
    for c in (False, True):
        si = np.where(c0 == c)[0]; sb = np.where((cl == c) & (((cur[:, 2] > 127) != cl) | ~inn))[0]
        if len(si) > 20 and len(sb): D, J = cKDTree(Fi[si]).query(F[sb], k=5, distance_upper_bound=.05); md = np.nanmedian(pick(mv[si], D, J, len(si))[..., 1], 1); u = ~np.isnan(md) & ((np.abs(md - cur[sb, 1]) > 30) | ((cur[sb, 2] > 127) != c)); new[sb[u], 1] = md[u]
    o = m.copy(); o[q] = new.clip(0, 255).astype(np.uint8); o = fillnear(o, q); im['m'] = o; r = [f"m 改 {int((np.abs(new[:, 2] - cur[:, 2]) > 120).sum())}"]
    for k in 'bn':
        a = im[k]; g = G[a.shape[0]]; q = g['any']; F = g['F'][q]; inn = g['inn'][q]; cur = a[q].astype(np.float32); cl, tr, _ = lab(F); cl0 = cl.copy(); cl, tr, near, sd, zz = col.apply(F[:, :3], cl, tr); new = cur.copy(); hs = cur; clr = cl.copy(); cl = cl & ~((k == 'b') & (zz < .0055)); sa = (hs.max(1) - hs.min(1)) / np.maximum(hs.max(1), 1); wh = (sa < .17) & (hs.max(1) > 100); fx = 0
        for c in (False, True):
            good = inn & (cl0 == c) & (cl == c)
            if k == 'b' and not c: good &= ~(near & wh)      # 皮膚的樣本不要取到白邊
            si = np.where(good)[0]; sb = np.where((cl == c) & (~inn | (cl0 != cl) | (near & (wh if k == 'b' and not c else False))))[0]
            if len(si) < 20 or not len(sb): continue
            D, J = cKDTree(F[si]).query(F[sb], k=7, distance_upper_bound=.05); md = np.nanmedian(pick(cur[si], D, J, len(si)), 1); dev = np.abs(cur[sb] - md).max(1); th = dict(b=14 if not c else 20, n=22)[k]; ch = (cl0[sb] != cl[sb]) | (near[sb] & wh[sb] & (not c)); bad = ((dev > th) | ch) & ~np.isnan(md[:, 0]); w = np.where(ch, 1, np.clip((dev - th) / th, 0, 1) * .5 + .5)[:, None]; new[sb[bad]] = (cur[sb] * (1 - w) + md * w)[bad]; fx += int(bad.sum())
        x = a.copy(); x[q] = new.clip(0, 255).astype(np.uint8); im[k] = fillnear(x, q); r.append(f'{k} 修 {fx}/{len(cur)}')
    for k in 'bnm': cv2.imwrite(f'{out}/{n}_{k}.webp', im[k], [cv2.IMWRITE_WEBP_QUALITY, dict(b=88, n=78, m=90)[k]])
    print(n, '褲管白邊', int(hm.sum()), '領口', col.n is not None, '袖口', col.A[1][2] is not None, ' | '.join(r), 'KB', sum(os.path.getsize(f'{out}/{n}_{k}.webp') for k in 'bnm') // 1024, flush=True)
if __name__ == '__main__': os.makedirs(sys.argv[2], exist_ok=True); [run(n, sys.argv[1], sys.argv[2]) for n in sys.argv[3:]]
