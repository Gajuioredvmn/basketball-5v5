# 貼圖處理：隊服遮罩（主色／滾邊）、布料改成灰階（遊戲裡再上隊色）、粗糙度
from char import *; from scipy import ndimage as ndi; import subprocess, struct
def raster(c, att, S):
    out = np.zeros((S, S, att.shape[1]), np.float32); cov = np.zeros((S, S), np.uint8); L.rast(len(c['idx']) // 3, c['idx'], np.ascontiguousarray(c['uv'].astype(np.float32)), np.ascontiguousarray(att.astype(np.float32)), att.shape[1], S, S, out, cov); return out, cov
def fillnear(img, valid):
    i = ndi.distance_transform_edt(~valid, return_distances=False, return_indices=True); return img[i[0], i[1]]
def textures(c, S=1024, uniform=True):
    d, P, H = c['dir'], c['pos'], c['pos'][:, 1].max(); XW = c['XW']; g = lambda *b: XW[:, [XI[x] for x in b]].sum(1)
    hand = g('LForeArm', 'RForeArm', 'LForeTw', 'RForeTw', 'LHand', 'RHand') + XW[:, 24:].sum(1); head = g('Head')
    M, cov = raster(c, np.column_stack([P, c['nor'], hand, head]), S); ok = cov > 0; pm, nm = M[..., :3], M[..., 3:6]
    base = cv2.imread(d + '/base.png'); mr = cv2.imread(d + '/mr.png'); nrm = cv2.imread(d + '/normal.png')
    b1 = cv2.resize(base, (S, S), interpolation=cv2.INTER_AREA); hs = b1.astype(float); V = hs.max(2) / 255; Sa = (hs.max(2) - hs.min(2)) / np.maximum(hs.max(2), 1)
    y = pm[..., 1]; cloth = np.zeros((S, S)); trim = np.zeros((S, S), bool)
    if uniform:
        cand = ok & (M[..., 6] < .3) & (M[..., 7] < .5) & (y > .29 * H) & (y < .87 * H); white = cand & (Sa < .17) & (V > .40)
        vs = .006; lo = pm[ok].min(0) - .03; dim = np.ceil((pm[ok].max(0) + .03 - lo) / vs).astype(int); vx = lambda q: tuple(np.clip(((q - lo) / vs).astype(int), 0, dim - 1).T)
        A1, A0 = np.zeros(dim, np.float32), np.zeros(dim, np.float32); np.add.at(A0, vx(pm[cand]), 1); np.add.at(A1, vx(pm[white]), 1); k = 1.1
        fr_ = ndi.gaussian_filter(A1, k) / np.maximum(ndi.gaussian_filter(A0, k), 1e-6); cl = np.zeros((S, S), bool); cl[cand] = fr_[vx(pm[cand])] > .5
        # 布料：只留大塊（去掉小雜點）；滾邊：領口、袖口（靠近皮膚的布）
        skinv = np.zeros(dim, bool); sk = cand & ~cl & (Sa > .2); sv = np.zeros(dim, np.float32); np.add.at(sv, vx(pm[sk]), 1); skinv = sv > 1; dist = ndi.distance_transform_edt(~skinv) * vs
        up = cand & cl & (y > .60 * H); t1 = np.zeros((S, S), bool); t1[up] = dist[vx(pm[up])] < .017; clv = np.zeros(dim, np.float32); np.add.at(clv, vx(pm[cl]), 1); dc = ndi.distance_transform_edt(~(clv > 1)) * vs
        near = cand & ~cl & (y > .60 * H); t2 = np.zeros((S, S), bool); t2[near] = dc[vx(pm[near])] < .0075     # 皮膚側的白邊雜點也蓋掉
        trim |= t1 | t2; cl |= t2
        lw = cl & (y < .62 * H)      # 短褲下緣
        for sg in (1, -1):
            m = lw & (pm[..., 0] * sg > 0); q = pm[m]; cx, cz = np.median(q[q[:, 1] < np.percentile(q[:, 1], 30)][:, [0, 2]], 0); th = np.arctan2(pm[..., 0] - cx, pm[..., 2] - cz); bi = ((th + np.pi) / (2 * np.pi) * 36).astype(int) % 36; hem = np.full(36, np.nan)
            for b in range(36):
                yy = y[m & (bi == b)]; hem[b] = np.percentile(yy, .8) if len(yy) > 30 else np.nan
            hem = np.where(np.isnan(hem), np.nanmedian(hem), hem); hem = np.minimum(hem, np.nanmedian(hem) + .03); hem = ndi.gaussian_filter1d(hem, 1.2, mode='wrap'); trim |= m & (y - hem[bi] < .021)
        for sg in (1, -1):            # 身側直條
            nx = nm[..., 0] * sg / np.maximum(np.linalg.norm(nm, axis=2), 1e-6); ys = np.arange(.30 * H, .80 * H, .02); zs = []
            for y0 in ys:
                m = cl & (np.abs(y - y0) < .02) & (nx > .9) & (pm[..., 0] * sg > .06); zs.append(np.median(pm[..., 2][m]) if m.sum() > 40 else np.nan)
            zs = np.array(zs); good = ~np.isnan(zs); 
            if good.sum() > 4:
                zs = ndi.gaussian_filter1d(np.interp(ys, ys[good], zs[good]), 4); zc = np.interp(y, ys, zs); trim |= cl & (nx > .35) & (pm[..., 0] * sg > .06) & (np.abs(pm[..., 2] - zc) < .021)
        c['hemY'] = float(np.nanmin(hem)); cloth = cl.astype(float); c['clothMask'] = cl
        # 布料改灰階並正規化亮度
        big = cv2.resize(cl.astype(np.float32), (2048, 2048), interpolation=cv2.INTER_LINEAR)
    er = cv2.erode(ok.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0; mask = np.where(cloth > 0, 255, 0).astype(np.uint8); mask = fillnear(mask, er); trm = np.where(trim & (cloth > 0), 255, 0).astype(np.uint8); trm = fillnear(trm, er)
    bs = cv2.resize(base, (S, S), interpolation=cv2.INTER_AREA).astype(np.float32)
    if uniform:
        gray = bs @ np.array([.114, .587, .299], np.float32); ref = np.percentile(gray[cloth > 0], 80); gray = np.clip(gray / ref * 236, 0, 255); gray = np.maximum(gray, 118); mk = (mask > 60)[..., None]; bs = np.where(mk, gray[..., None], bs)
    rough = cv2.resize(mr, (S, S), interpolation=cv2.INTER_AREA)[..., 1].astype(np.float32); hair = ok & (M[..., 7] > .5) & (V < .30); rough = np.where(mask > 60, 215, np.clip(rough, 95, 235)); rough = np.where(hair, np.clip(rough, 150, 220), rough)
    if not uniform: rough = np.clip(rough, 150, 235)
    skin = ok & (mask < 60) & (Sa > .2) & (V > .3) & ~hair; rough = np.where(skin, np.clip(rough, 118, 165), rough); rough = fillnear(rough, er); bs = fillnear(bs, er)
    n1 = cv2.resize(nrm, (S, S), interpolation=cv2.INTER_AREA).astype(np.float32) / 127.5 - 1; n1 /= np.maximum(np.linalg.norm(n1, axis=2, keepdims=True), 1e-6)
    c.update(tbase=np.clip(bs, 0, 255).astype(np.uint8), tnorm=fillnear(((n1 + 1) * 127.5).clip(0, 255).astype(np.uint8), er), torm=np.dstack([trm, rough.astype(np.uint8), mask]))  # BGR：B=滾邊 G=粗糙 R=布料
    return c
if __name__ == '__main__':
    n = sys.argv[1]; c = textures(finish(build(n, False))); os.makedirs('out', exist_ok=True)
    cv2.imwrite('/tmp/t_base.png', c['tbase']); cv2.imwrite('/tmp/t_mask.png', c['torm'][..., 2]); cv2.imwrite('/tmp/t_rough.png', c['torm'][..., 1]); print('hem', c.get('hemY'))
    cv2.imwrite('/tmp/t_all.jpg', np.hstack([cv2.resize(x, (800, 800)) for x in (c['tbase'], cv2.cvtColor(c['torm'][..., 2], cv2.COLOR_GRAY2BGR), c['tnorm'])]))
