# 貼圖接縫修補：每片貼圖邊緣的像素，跟 3D 上最近的內部像素比，差太多（白點、黑點、別片的顏色）就換成附近的顏色；片與片之間的空隙補滿
# python3 seamfix.py 來源資料夾 輸出資料夾 名稱…
from tex import *; from scipy.spatial import cKDTree
def seam(n, src, out):
    V = np.fromfile(f'/tmp/dump/{n}.v', np.float32).reshape(-1, 8); I = np.fromfile(f'/tmp/dump/{n}.i', np.uint32); im = {k: cv2.imread(f'{src}/{n}_{k}.webp') for k in 'bnm'}; r = []
    done = {}
    for k in 'bnm':
        a = im[k]; S = a.shape[0]
        if S not in done:
            c = dict(idx=I, uv=V[:, 6:8]); M, cov = raster(c, V[:, :6].copy(), S); ok = cov == 2; any_ = cov > 0; d = cv2.distanceTransform(ok.astype(np.uint8), cv2.DIST_L2, 5); wd = max(1.6, 2.6 * S / 1024); inn = ok & (d > wd); bd = any_ & ~inn
            F = np.concatenate([M[..., :3], M[..., 3:6] * .012], -1); T = cKDTree(F[inn]); D, J = T.query(F[bd], k=7, distance_upper_bound=.022); done[S] = (any_, inn, bd, D, J)
        any_, inn, bd, D, J = done[S]; A = a[inn].astype(np.float32); A = np.vstack([A, np.full((1, 3), np.nan)]); N = A[np.minimum(J, len(A) - 1)]; near = np.where((D <= np.maximum(D[:, :1] * 1.8, .006))[..., None], N, np.nan)
        import warnings; warnings.simplefilter('ignore'); med = np.nanmedian(near, 1); cur = a[bd].astype(np.float32); dev = np.abs(cur - med).max(1); th = dict(b=15, n=22, m=36)[k]; bad = (dev > th) & ~np.isnan(med[:, 0]); new = cur.copy(); w = np.clip((dev - th) / th, 0, 1)[:, None] * .5 + .5; new[bad] = (cur * (1 - w) + med * w)[bad]
        o = a.copy(); o[bd] = new.clip(0, 255).astype(np.uint8); o = fillnear(o, any_); r.append(f'{k} {S} 邊緣 {bd.sum()} 修 {bad.sum()} ({bad.mean()*100:.0f}%)')
        cv2.imwrite(f'{out}/{n}_{k}.webp', o, [cv2.IMWRITE_WEBP_QUALITY, dict(b=88, n=78, m=86)[k]])
    print(n, ' | '.join(r), 'KB', sum(os.path.getsize(f'{out}/{n}_{k}.webp') for k in 'bnm') // 1024, '原', sum(os.path.getsize(f'{src}/{n}_{k}.webp') for k in 'bnm') // 1024, flush=True)
if __name__ == '__main__':
    os.makedirs(sys.argv[2], exist_ok=True); [seam(n, sys.argv[1], sys.argv[2]) for n in sys.argv[3:]]
