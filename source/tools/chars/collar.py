# 領口、袖口重畫：用 3D 位置算出平滑、左右對稱的邊界，滾邊一樣寬；同時修掉貼圖接縫的雜點   python3 collar.py 來源 輸出 名稱…
from seamfix import *; from scipy.ndimage import gaussian_filter1d, median_filter
import json; BNM = 'Hips Spine Chest UpperChest Neck Head LShoulder LArm LForeArm LHand RShoulder RArm RForeArm RHand'.split(); NB_ = 60; W_ = .0185; SDW = .10   # SDW：遮罩裡邊緣斜坡的寬度（公尺）。0.5 的地方就是邊緣，往兩邊各 5 公分線性變到 0 與 1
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
        if s.n is not None: sm = gaussian_filter1d(median_filter(s.n, 7, mode='wrap'), 3.2, mode='wrap'); wb = np.clip((np.abs(s.ba) - np.radians(95)) / np.radians(30), 0, 1); s.n = s.n * (1 - wb) + sm * wb
        s.hb = None
        if s.n is not None:   # 後領口的高度：±150 度附近邊界的高度當基準；正後方比它低很多（V 字、缺口）就改用「照高度畫的弧線」
            a_, v_, dom_ = s.neck(P); z_ = v_ - at_(s.n, a_); dy_ = P[:, 1] - s.C[1]; ab = np.abs(a_); nb = dom_ & (np.abs(z_) < .006 * s.k) & (np.abs(P[:, 0]) < s.sx); k1 = nb & (ab > np.radians(140)) & (ab < np.radians(160)); k2 = nb & (ab > np.radians(168))
            if k1.sum() > 6: h150 = float(np.median(dy_[k1])); hc = float(np.median(dy_[k2])) if k2.sum() > 3 else h150 - 1; s.hb = h150; s.hb0 = (h150, hc)
        for sg, b in ((1, 'L'), (-1, 'R')): u = j[b + 'ForeArm'] - j[b + 'Arm']; s.A[sg] = [j[b + 'Arm'], u / np.linalg.norm(u), None]
        s.T1, s.T0 = cKDTree(P[c][:, :3]), cKDTree(P[~c][:, :3])
        L = []
        for sg in (1, -1): a, v, dom = s.arm(P, sg); r, _ = loop(a[dom], v[dom], c[dom], .03 * s.k, .22 * s.k, False); L.append(r)
        if all(x is not None for x in L): m = (L[0] + L[1]) / 2; s.A[1][2] = s.A[-1][2] = m   # 左右袖口用同一條曲線
    def neck(s, P): d = P[:, :3] - s.C; h = np.hypot(d[:, 0], d[:, 2]); return np.arctan2(d[:, 0], d[:, 2]), h - d[:, 1] * .8, (np.linalg.norm(d, axis=1) < .30 * s.k) & (d[:, 1] > -.24 * s.k)
    def arm(s, P, sg, use_w=False):   # 袖口：從側面看是一圈，圈內是皮膚；越往脖子那側越是布料。垂下來的手臂不算。
        # 找曲線時（use_w=False）用「離手臂軸多近」排除手臂，身體側面被手臂擋住、貼圖很亂的那一條也一起排除；
        # 套用時（use_w=True）改看這個像素是掛在手臂骨頭還是身體上：身體側面那一條也照曲線分成球衣或皮膚，不會留下一條破破的膚色
        A, u, _ = s.A[sg]; d = P[:, :3] - A; t = d @ u; rho = np.linalg.norm(d - t[:, None] * u, axis=1); y, z = d[:, 1] + .04 * s.k, d[:, 2]; onarm = (P[:, 3] > .5) if (use_w and P.shape[1] > 3) else ((t > .065 * s.k) & (rho < .072 * s.k)); return np.arctan2(z, y), np.hypot(y, z) - .8 * (P[:, 0] * sg - A[0] * sg), (np.linalg.norm(d, axis=1) < .24 * s.k) & (P[:, 0] * sg > .04 * s.k) & ~onarm
    def apply(s, P, cl, tr):   # cl 布料、tr 滾邊（0..1）；領口與袖口附近改用平滑曲線
        cl = cl.copy(); tr = tr.copy(); w = W_ * s.k; near = np.zeros(len(P), bool); keep = np.ones(len(P), bool); ring = np.zeros(len(P)); zz = np.full(len(P), 9.); wb = np.full(len(P), w * 1.05); deep = np.zeros(len(P), bool); ed = lambda x, a, b: np.clip((x - a) / .0022 + .5, 0, 1) * np.clip((b - x) / .0022 + .5, 0, 1)
        back = np.zeros(len(P))
        if s.n is not None and s.hb is not None: a, v, dom = s.neck(P); ab = np.abs(a); back = np.where(dom, np.clip((ab - np.radians(133)) / np.radians(15), 0, 1), 0)
        if s.n is not None: a, v, dom = s.neck(P); z = v - at_(s.n, a); z = z if s.hb is None else z * (1 - back) + (s.hb - .008 * s.k * np.clip((np.abs(a) - np.radians(150)) / np.radians(30), 0, 1) - (P[:, 1] - s.C[1])) * 1.45 * back; q = dom & (np.abs(z) < .052 * s.k) & (np.abs(P[:, 0]) < s.sx); near |= q; keep &= ~q | (z > 0); wb = np.where(q & (z < zz), w * 1.12, wb); zz = np.where(q, np.minimum(zz, z), zz); ring = np.maximum(ring, np.where(q, ed(z, -.01, w * 1.12), 0)); tr[dom & (z > .04 * s.k) & (z < .11 * s.k) & (np.abs(P[:, 0]) < s.sx - .05 * s.k)] = 0   # 原本歪掉的舊滾邊拿掉
        for sg in (1, -1):
            if s.A[sg][2] is None: continue
            a, v, dom = s.arm(P, sg, True); z = v - at_(s.A[sg][2], a); q = dom & (np.abs(z) < .05 * s.k); near |= q; keep &= ~q | (z > 0); deep |= dom & (z >= .05 * s.k) & (P[:, 1] - s.A[sg][0][1] < -.07 * s.k) & ((P[:, 3] < .5) if P.shape[1] > 3 else False); zz = np.where(q, np.minimum(zz, z), zz); ring = np.maximum(ring, np.where(q, ed(z, -.01, w * 1.05), 0))
        # 只准在原本的布料邊緣附近改：離布料太遠的皮膚不會變成衣服，離皮膚太遠的衣服也不會變成皮膚
        q = np.where(near)[0]; dc, _ = s.T1.query(P[q][:, :3], distance_upper_bound=.08); ds, _ = s.T0.query(P[q][:, :3], distance_upper_bound=.09); ko = np.where(keep[q], cl[q] | (dc < (.030 + .035 * back[q]) * s.k), cl[q] & ~(ds < (.034 + .04 * back[q]) * s.k)); cl[q] = ko
        # 腋下正下方、身體側面：離袖口曲線很遠（一定是球衣）卻還是皮膚的一條（原本被垂著的手臂擋住，貼圖是亂的）→ 改成球衣
        qd = np.where(deep & ~cl)[0]
        if len(qd): dd, _ = s.T1.query(P[qd][:, :3], distance_upper_bound=.05); cl[qd[np.isfinite(dd) & (dd < .035 * s.k)]] = True
        s.deep = deep; tr[near] = ring[near]; e = near & (cl == (zz > 0)); sd = np.where(e, np.clip(zz / SDW + .5, 0, 1), cl * 1.); tr[~cl & ~(e & (zz > -.006))] = 0; s.trs = np.where(e, np.clip((wb - zz) / SDW + .5, 0, 1), tr); return cl, tr, near, sd, np.where(e, zz, np.where(cl, 9., -9.))
def cover(F, isl, cl, tr, near):
    # 領口、袖口附近，兩片模型疊在一起的地方（例：後頸那一片的下緣蓋在球衣背面那一片的上緣外面）：被蓋住的像素原本照自己的位置畫，
    # 姿勢一變、兩片稍微錯開，底下那片就會從縫裡露出一條不一樣的顏色（滾邊中間夾一條球衣色、或滾邊下面多一條白邊）。
    # 被蓋住的像素改成跟蓋住它的那一片同一類（布料／皮膚、有沒有滾邊），露出來也看不出來。
    P = F[:, :3]; N = F[:, 3:6] / NW; q = np.where(near)[0]; cl = cl.copy(); tr = tr.copy()
    if not len(q): return cl, tr, 0
    T = cKDTree(P); nb = T.query_ball_point(P[q], .016); n = 0
    for i, L in zip(q, nb):
        L = np.asarray(L); L = L[isl[L] != isl[i]]
        if not len(L): continue
        d = P[L] - P[i]; h = d @ N[i]; lat = np.sqrt(np.maximum((d * d).sum(1) - h * h, 0)); k = (h > .0008) & (h < .015) & (lat < .004) & ((N[L] @ N[i]) > .2)
        if not k.any(): continue
        j = L[k][np.argmin(lat[k] + h[k] * .3)]
        if cl[j] != cl[i] or abs(tr[j] - tr[i]) > .2: cl[i] = cl[j]; tr[i] = tr[j]; n += 1
    return cl, tr, n
def sleeve(n, g, img):
    # 手臂上的袖套只畫了半圈（原始模型手臂垂著，靠身體那一側看不到，貼圖沒畫到）：手一舉起來，內側就是一塊邊緣糊糊的膚色。
    # 沿著上臂、前臂每 1 公分一圈，深色或白色佔了那一圈的 25%～93% 就把整圈補滿（顏色取最近的同色像素）。
    if g['aw'] is None: return 0
    d_ = json.load(open(f'/tmp/dump/{n}.json')); J = np.array(d_['jp']); k = d_['H'] / 1.9; q = g['any']; P = g['F'][q][:, :3]; aw = g['aw'][q]; inn = g['inn'][q]; c = img[q].astype(np.float32); mx = c.max(1); sat = (mx - c.min(1)) / np.maximum(mx, 1); new = c.copy(); tot = 0
    for sg, bn in ((1, 7), (-1, 11)):
        for seg in (0, 1):
            A, E = J[bn + seg], J[bn + seg + 1]; L = np.linalg.norm(E - A); u = (E - A) / L; d = P - A; t = d @ u; r = d - t[:, None] * u; rho = np.linalg.norm(r, axis=1); ex = np.array([sg, 0, 0.]) - u * (u[0] * sg); ex /= np.linalg.norm(ex); ey = np.cross(u, ex); ab = ((np.arctan2(r @ ey, r @ ex) + np.pi) / (2 * np.pi) * 24).astype(int) % 24
            kk = (aw > .5) & (t > .02) & (t < L) & (rho < .08 * k)
            for m_, core, wide in ((mx < 75, mx < 52, mx < 105), ((sat < .14) & (mx > 170), (sat < .10) & (mx > 185), (sat < .17) & (mx > 160))):   # core：袖套本身的顏色（不取邊緣糊掉的中間色）；wide：連糊掉的邊也算
                fill = np.zeros(len(P), bool); bins = []
                for t0 in np.arange(.02, L, .01):
                    s_ = kk & (t >= t0) & (t < t0 + .01); si = s_ & inn
                    if si.sum() < 40: continue
                    f = np.array([m_[si & (ab == i)].mean() if (si & (ab == i)).any() else np.nan for i in range(24)]); cov = np.nanmean(f > .5); bins.append((t0, cov, s_))
                    if .25 < cov < .93: fill |= s_ & ~m_
                # 袖套邊緣外面 6 公分內、不到四分之一圈的零星深色（半圈袖套糊出去的邊）：清掉，改回皮膚色
                ring = [t0 for t0, cov, _ in bins if cov > .25]; clr = np.zeros(len(P), bool)
                if ring:
                    for t0, cov, s_ in bins:
                        if cov <= .25 and min(abs(t0 - x) for x in ring) < .06: clr |= s_ & wide
                    sk_ = np.where(kk & inn & ~wide & ~fill & (mx > 95) & (sat > .18))[0]; ci = np.where(clr)[0]
                    if len(ci) > 10 and len(sk_) > 50:
                        D, Jn = cKDTree(P[sk_]).query(P[ci], k=7, distance_upper_bound=.08); ok = np.isfinite(D[:, 0]); md = np.nanmedian(np.where(np.isfinite(D)[..., None], c[sk_][np.minimum(Jn, len(sk_) - 1)], np.nan), 1); new[ci[ok]] = md[ok]; tot += int(ok.sum())
                src_ = np.where(kk & core & inn)[0]; fi = np.where(fill)[0]
                if len(fi) < 30 or len(src_) < 50: continue
                D, Jn = cKDTree(P[src_]).query(P[fi], k=7, distance_upper_bound=.12); ok = np.isfinite(D[:, 0]); md = np.nanmedian(np.where(np.isfinite(D)[..., None], c[src_][np.minimum(Jn, len(src_) - 1)], np.nan), 1); new[fi[ok]] = md[ok]; tot += int(ok.sum())
    if tot: o = img.copy(); o[q] = new.clip(0, 255).astype(np.uint8); img[:] = fillnear(o, q)
    return tot
def hem(n, P, c, b):   # 褲管下緣翻起來的白邊（布料的背面與厚度）：算成滾邊，不要露出一條破破的白色
    d = json.load(open(f'/tmp/dump/{n}.json')); J = np.array(d['jp']); k = d['H'] / 1.9; hi = b.max(1); sa = (hi - b.min(1)) / np.maximum(hi, 1); o = np.zeros(len(P), bool)
    for up, ft in ((14, 16), (18, 20)):
        A, B = J[up], J[ft]; t = np.clip((A[1] - P[:, 1]) / (A[1] - B[1]), 0, 1)[:, None]; ax = A + (B - A) * t; r = np.hypot(P[:, 0] - ax[:, 0], P[:, 2] - ax[:, 2]); s = (r < .17 * k) & (P[:, 0] * A[0] > 0) & (P[:, 1] < A[1] - .12 * k) & (P[:, 1] > B[1] + .15 * k)
        if (s & c).sum() < 50: continue
        y0 = np.percentile(P[s & c][:, 1], 3); o |= s & ~c & (np.abs(P[:, 1] - y0) < .06 * k) & (r > .074 * k) & (sa < .20) & (hi > 95)
    if o.any() and c.any(): D, _ = cKDTree(P[c]).query(P[o], distance_upper_bound=.035); o[np.where(o)[0][~np.isfinite(D)]] = False
    return o
def run(n, src, out):
    V = np.fromfile(f'/tmp/dump/{n}.v', np.float32).reshape(-1, 8); I = np.fromfile(f'/tmp/dump/{n}.i', np.uint32); im = {k: cv2.imread(f'{src}/{n}_{k}.webp') for k in 'bnm'}; G = {}; AW = np.fromfile(f'/tmp/dump/{n}.w', np.float32) if os.path.exists(f'/tmp/dump/{n}.w') else None
    for k in 'bnm':
        if im[k].shape[0] not in G: G[im[k].shape[0]] = geom(V, I, im[k].shape[0], AW)
    P4 = lambda g, sel: np.column_stack([g['F'][sel][:, :3], g['aw'][sel]]) if g['aw'] is not None else g['F'][sel][:, :3]
    m = im['m'].copy(); g = G[m.shape[0]]; Fi = g['F'][g['inn']]; mv = m[g['inn']].astype(np.float32); c0 = mv[:, 2] > 127; hm = hem(n, Fi[:, :3], c0, cv2.resize(im['b'], (m.shape[1], m.shape[0]), interpolation=cv2.INTER_AREA)[g['inn']].astype(np.float32)); mv[hm, 0] = mv[hm, 2] = 255; c0 |= hm; m[g['inn']] = mv.astype(np.uint8); T = cKDTree(Fi); col = Collar(n, P4(g, g['inn']), c0)
    def lab(F):   # 任何 3D 位置：是不是布料、滾邊多少（投票＋平滑領口）
        D, J = T.query(F, k=9, distance_upper_bound=.025); w = np.where(np.isfinite(D), 1 / (D + .002), 0); jj = np.minimum(J, len(c0)); c = np.append(c0, False)[jj]; s = np.maximum(w.sum(1), 1e-9); cl = (w * c).sum(1) / s > .5; ws = w * (c == cl[:, None]); tr = (ws * np.append(mv[:, 0], 0)[jj]).sum(1) / np.maximum(ws.sum(1), 1e-9) / 255; return cl, tr, w.sum(1) > 0
    q = g['any']; F = g['F'][q]; cl, tr, val = lab(F); inn = g['inn'][q]; cur = m[q].astype(np.float32); cl = np.where(inn, cur[:, 2] > 127, cl); tr = np.where(inn, cur[:, 0] / 255, tr); cl, tr, near, sd, zz = col.apply(P4(g, q), cl, tr); cl2, trs, ncv = cover(F, g['isl'][q], cl, col.trs, near); sd = np.where(cl2 != cl, cl2 * 1., sd); cl = cl2; new = cur.copy(); new[:, 2] = sd * 255; new[:, 0] = trs * 255
    # 粗糙度：同類的附近中位數（類別改了或在邊緣且差很多）
    for c in (False, True):
        si = np.where(c0 == c)[0]; sb = np.where((cl == c) & (((cur[:, 2] > 127) != cl) | ~inn))[0]
        if len(si) > 20 and len(sb): D, J = cKDTree(Fi[si]).query(F[sb], k=5, distance_upper_bound=.05); md = np.nanmedian(pick(mv[si], D, J, len(si))[..., 1], 1); u = ~np.isnan(md) & ((np.abs(md - cur[sb, 1]) > 30) | ((cur[sb, 2] > 127) != c)); new[sb[u], 1] = md[u]
    o = m.copy(); o[q] = new.clip(0, 255).astype(np.uint8); o[g['keep']] = m[g['keep']]; o[g['keep'], 2] = 0; o[g['keep'], 0] = 0; o = fillnear(o, q); im['m'] = o; r = [f"m 改 {int((np.abs(new[:, 2] - cur[:, 2]) > 120).sum())} 被蓋住改 {ncv}"]
    for k in 'bn':
        a = im[k]; g = G[a.shape[0]]; q = g['any']; F = g['F'][q]; inn = g['inn'][q]; cur = a[q].astype(np.float32); cl, tr, _ = lab(F); cl0 = cl.copy(); cl, tr, near, sd, zz = col.apply(P4(g, q), cl, tr); cl2, tr, _ = cover(F, g['isl'][q], cl, tr, near); zz = np.where(cl2 != cl, np.where(cl2, 9., -9.), zz); cl = cl2; new = cur.copy(); hs = cur; clr = cl.copy(); cl = cl & ~((k == 'b') & (zz < .0055)); sa = (hs.max(1) - hs.min(1)) / np.maximum(hs.max(1), 1); wh = (sa < .17) & (hs.max(1) > 100); fx = 0
        # 領口、袖口內側皮膚上殘留的白霧（原本貼圖把滾邊畫歪、暈到皮膚上）：比這個人附近皮膚的飽和度低很多的，當成舊滾邊重畫成皮膚
        wash = np.zeros(len(cur), bool)
        if k == 'b':
            dyj = F[:, 1] - col.C[1]; ref = inn & ~cl0 & ~cl & ~near & (dyj > -.12 * col.k) & (dyj < .13 * col.k) & (hs.max(1) > 70)
            if ref.sum() > 200: sr = float(np.median(sa[ref])); wash = near & ~cl & ~cl0 & (sa < sr * .74) & (hs.max(1) > 85)
        for c in (False, True):
            good = inn & (cl0 == c) & (cl == c)
            if k == 'b': good &= ~(near & wh) & ~wash      # 皮膚、布料的樣本都不要取到白邊、白霧
            old = (near & wh & (tr < .12)) | (wash & (not c)) | (near & (tr > .25) & c) if k == 'b' else np.zeros(len(cur), bool)   # 新滾邊以外、領口袖口附近的白色＝原本貼圖畫的舊滾邊；新滾邊底下的顏色一律重畫成乾淨的布料底色（不然滾邊會透出原本的髒色、膚色）
            si = np.where(good)[0]; sb = np.where((cl == c) & (~inn | (cl0 != cl) | old))[0]
            if len(si) < 20 or not len(sb): continue
            D, J = cKDTree(F[si]).query(F[sb], k=7, distance_upper_bound=.05); md = np.nanmedian(pick(cur[si], D, J, len(si)), 1)
            if k == 'b' and c:   # 新滾邊底下一律用同一個乾淨的布料底色：照附近取樣會取到底下別層的髒色，滾邊上會出現一塊一塊直邊的色塊
                gw = good & wh & ~near
                if gw.sum() > 200: tb = np.median(cur[gw], 0); it = near[sb] & (tr[sb] > .25); md[it] = tb
            dev = np.abs(cur[sb] - md).max(1); th = dict(b=14 if not c else 20, n=22)[k]; ch = (cl0[sb] != cl[sb]) | old[sb]; bad = ((dev > th) | ch) & ~np.isnan(md[:, 0]); w = np.where(ch, 1, np.clip((dev - th) / th, 0, 1) * .5 + .5)[:, None]; new[sb[bad]] = (cur[sb] * (1 - w) + md * w)[bad]; fx += int(bad.sum())
        x = a.copy(); x[q] = new.clip(0, 255).astype(np.uint8); x[g['keep']] = a[g['keep']]; im[k] = fillnear(x, q); sl = sleeve(n, g, im[k]) if k == 'b' else 0; r.append(f'{k} 修 {fx}/{len(cur)}' + (f' 袖套補圈 {sl}' if sl else ''))
    im['m'][..., 1] = (im['m'][..., 1] // 8) * 8 + 4   # 遮罩要無失真存（邊緣斜坡被失真壓縮會歪掉一兩公分）；粗糙度分成 32 階，檔案才不會變大太多
    # 腋下補的面在貼圖上只有一小塊純色（整塊算皮膚），沒辦法在貼圖裡畫出袖口的邊。改成每個補面頂點記下「離袖口曲線多遠」（跟遮罩裡的斜坡同一種編碼，1~255；0＝不是補面），
    # 畫面上補面就照頂點之間內插出來的距離決定是球衣、滾邊還是皮膚，袖口的邊才會連續地繞過腋下
    g0 = G[im['m'].shape[0]]; pv = np.where(g0['fixc'][g0['lab']])[0]; sdv = np.zeros(len(V), np.uint8)
    if len(pv) and AW is not None and col.A[1][2] is not None:
        for sg in (1, -1):
            kk = pv[(V[pv, 0] * sg) > 0]
            if not len(kk): continue
            P4v = np.column_stack([V[kk, :3], AW[kk]]); a_, v_, _ = col.arm(P4v, sg, True); z_ = v_ - at_(col.A[sg][2], a_); z_ = np.where(AW[kk] > .5, np.minimum(z_, -.012), z_); sdv[kk] = np.clip(np.round((.5 + z_ / SDW) * 254) + 1, 1, 255)
    sdv.tofile(f'{out}/{n}.sd'); r.append(f'補面頂點 {len(pv)}')
    for k in 'bnm': cv2.imwrite(f'{out}/{n}_{k}.webp', im[k], [cv2.IMWRITE_WEBP_QUALITY, dict(b=88, n=78, m=101)[k]])
    print(n, '褲管白邊', int(hm.sum()), '領口', col.n is not None, '袖口', col.A[1][2] is not None, ' | '.join(r), 'KB', sum(os.path.getsize(f'{out}/{n}_{k}.webp') for k in 'bnm') // 1024, flush=True)
if __name__ == '__main__': os.makedirs(sys.argv[2], exist_ok=True); [run(n, sys.argv[1], sys.argv[2]) for n in sys.argv[3:]]
