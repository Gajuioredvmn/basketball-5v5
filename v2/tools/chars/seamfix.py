# 貼圖接縫修補：每片貼圖邊緣的像素，先看它在 3D 上屬於布料還是皮膚（附近內部像素投票），再跟同一類的附近內部像素比，差太多（白點、黑點、別片的顏色）就換掉；片與片之間的空隙補滿
# python3 seamfix.py 來源資料夾 輸出資料夾 名稱…
from tex import *; from scipy.spatial import cKDTree; import warnings; warnings.simplefilter('ignore')
NW = .012
def geom(V, I, S, AW=None):
    M, cov = raster(dict(idx=I, uv=V[:, 6:8]), V[:, :6].copy(), S); ok = cov == 2; any_ = cov > 0; d = cv2.distanceTransform(ok.astype(np.uint8), cv2.DIST_L2, 5); wd = max(1.6, 2.6 * S / 1024); inn = ok & (d > wd); F = np.concatenate([M[..., :3], M[..., 3:6] * NW], -1)
    # 腋下補面用的純色小方塊（重排貼圖時固定成 26 像素見方）：整塊是同一個顏色、同一類，邊緣不用修（修了反而會被隔壁那一類的顏色吃掉一圈）
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    T3 = I.reshape(-1, 3).astype(int); e = np.vstack([T3[:, [0, 1]], T3[:, [1, 2]]]); _, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(V), len(V))), directed=False); nc = lab.max() + 1
    mn = np.full((nc, 2), 9.); mx = np.full((nc, 2), -9.); np.minimum.at(mn, lab, V[:, 6:8]); np.maximum.at(mx, lab, V[:, 6:8]); fixc = (np.abs((mx - mn) * 1024 - 25) < 1.3).all(1); keep = np.zeros((S, S), bool)
    for g_ in np.where(fixc)[0]: keep[int(mn[g_, 1] * S) - 1:int(mx[g_, 1] * S) + 3, int(mn[g_, 0] * S) - 1:int(mx[g_, 0] * S) + 3] = True
    inn = inn & ~keep; any_k = any_ & ~keep
    Ml, _ = raster(dict(idx=I, uv=V[:, 6:8]), lab[:, None].astype(np.float32), S)   # 每個像素屬於哪一片（貼圖上相連的一塊）
    ys, xs = np.mgrid[0:S, 0:S]; return dict(S=S, F=F, inn=inn, bd=any_k & ~inn, any=any_ | keep, uv=np.stack([(xs + .5) / S, (ys + .5) / S], -1), isl=np.round(Ml[..., 0]).astype(np.int32), lab=lab, fixc=fixc, keep=keep, aw=None if AW is None else raster(dict(idx=I, uv=V[:, 6:8]), AW[:, None].astype(np.float32), S)[0][..., 0])
def pick(vals, D, J, n):   # 最近幾個的值；太遠的不算
    A = np.vstack([vals.astype(np.float32), np.full((1, vals.shape[1]), np.nan, np.float32)]); N = A[np.minimum(J, n)]; near = D <= np.maximum(D[:, :1] * 1.8, .006); return np.where(near[..., None], N, np.nan)
def seam(n, src, out):
    V = np.fromfile(f'/tmp/dump/{n}.v', np.float32).reshape(-1, 8); I = np.fromfile(f'/tmp/dump/{n}.i', np.uint32); im = {k: cv2.imread(f'{src}/{n}_{k}.webp') for k in 'bnm'}; G = {}; r = []
    for k in 'bnm':
        S = im[k].shape[0]
        if S not in G: G[S] = geom(V, I, S)
    # 1 布料／皮膚：用遮罩圖的內部像素當標準
    m = im['m']; g = G[m.shape[0]]; T = cKDTree(g['F'][g['inn']]); mv = m[g['inn']].astype(np.float32); cl_in = mv[:, 2] > 127; has = cl_in.mean() > .02
    def klass(F):
        D, J = T.query(F, k=9, distance_upper_bound=.025); w = np.where(np.isfinite(D), 1 / (D + .002), 0); c = np.append(cl_in, False)[np.minimum(J, len(cl_in))]; s = w.sum(1); return np.where(s > 0, (w * c).sum(1) / np.maximum(s, 1e-9), np.nan), D, J
    kb, D, J = klass(g['F'][g['bd']]); cur = m[g['bd']].astype(np.float32); new = cur.copy(); cls = kb > .5; val = ~np.isnan(kb)
    if has: new[val, 2] = np.where(cls, 255, 0)[val]
    same = np.append(cl_in, False)[np.minimum(J, len(cl_in))] == cls[:, None]; N = np.where(same[..., None], pick(mv, D, J, len(mv)), np.nan); med = np.nanmedian(N, 1); mn = np.nanmean(N[..., 0], 1); u = val & ~np.isnan(med[:, 1]); new[u, 1] = np.where(np.abs(cur[:, 1] - med[:, 1]) > 30, med[:, 1], cur[:, 1])[u]; new[u, 0] = np.where(np.abs(cur[:, 0] - mn) > 70, mn, cur[:, 0])[u]
    o = m.copy(); o[g['bd']] = new.clip(0, 255).astype(np.uint8); o = fillnear(o, g['any']); im['m'] = o; r.append(f"m 改類別 {int((np.abs(new[:, 2] - cur[:, 2]) > 120).sum())}/{len(cur)}")
    # 2 底色、法線：只跟同一類的比
    for k in 'bn':
        a = im[k]; g = G[a.shape[0]]; S = a.shape[0]; Sm = o.shape[0]; uv = g['uv'][g['inn']]; ci = o[np.clip((uv[:, 1] * Sm).astype(int), 0, Sm - 1), np.clip((uv[:, 0] * Sm).astype(int), 0, Sm - 1), 2] > 127; kb, _, _ = klass(g['F'][g['bd']]); cb = kb > .5; A = a[g['inn']]; Fi = g['F'][g['inn']]; Fb = g['F'][g['bd']]; cur = a[g['bd']].astype(np.float32); new = cur.copy(); fx = 0
        for c in (False, True):
            si = np.where(ci == c)[0]; sb = np.where(cb == c)[0]
            if len(si) < 20 or not len(sb): continue
            t = cKDTree(Fi[si]); D, J = t.query(Fb[sb], k=7, distance_upper_bound=.03); med = np.nanmedian(pick(A[si], D, J, len(si)), 1); dev = np.abs(cur[sb] - med).max(1); th = dict(b=14 if not c else 20, n=22)[k]; bad = (dev > th) & ~np.isnan(med[:, 0]); w = np.clip((dev - th) / th, 0, 1)[:, None] * .5 + .5; new[sb[bad]] = (cur[sb] * (1 - w) + med * w)[bad]; fx += int(bad.sum())
        q = a.copy(); q[g['bd']] = new.clip(0, 255).astype(np.uint8); im[k] = fillnear(q, g['any']); r.append(f'{k} 修 {fx}/{len(cur)}')
    for k in 'bnm': cv2.imwrite(f'{out}/{n}_{k}.webp', im[k], [cv2.IMWRITE_WEBP_QUALITY, dict(b=88, n=78, m=88)[k]])
    print(n, ' | '.join(r), 'KB', sum(os.path.getsize(f'{out}/{n}_{k}.webp') for k in 'bnm') // 1024, '原', sum(os.path.getsize(f'{src}/{n}_{k}.webp') for k in 'bnm') // 1024, flush=True)
if __name__ == '__main__':
    os.makedirs(sys.argv[2], exist_ok=True); [seam(n, sys.argv[1], sys.argv[2]) for n in sys.argv[3:]]
