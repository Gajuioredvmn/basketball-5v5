# 貼圖處理：隊服遮罩（主色／滾邊）、布料改成灰階（遊戲裡再上隊色）、粗糙度
from char import *; from scipy import ndimage as ndi; import subprocess, struct
def raster(c, att, S):
    out = np.zeros((S, S, att.shape[1]), np.float32); cov = np.zeros((S, S), np.uint8); L.rast(len(c['idx']) // 3, c['idx'], np.ascontiguousarray(c['uv'].astype(np.float32)), np.ascontiguousarray(att.astype(np.float32)), att.shape[1], S, S, out, cov); return out, cov
def fillnear(img, valid):
    i = ndi.distance_transform_edt(~valid, return_distances=False, return_indices=True); return img[i[0], i[1]]
def textures(c, S=1024, uniform=True):
    d, P, H = c['dir'], c['pos'], c['pos'][:, 1].max(); XW = c['XW']; g = lambda *b: XW[:, [XI[x] for x in b]].sum(1)
    hand = g('LForeArm', 'RForeArm', 'LForeTw', 'RForeTw', 'LHand', 'RHand') + XW[:, 24:].sum(1); head = g('Head')
    M, cov = raster(c, np.column_stack([P, c['nor'], hand, head, g('LArm', 'RArm') + hand, c['pz'] if 'pz' in c else np.zeros(len(P)), c['pd'] if 'pd' in c else np.full(len(P), .06)]), S); ok = cov > 0; pm, nm = M[..., :3], M[..., 3:6]; zon = M[..., 9]; zdl = M[..., 10]
    img = c.get('img') or {}; base = img['base'] if 'base' in img else cv2.imread(d + '/base.png'); mr = img['mr'] if 'mr' in img else cv2.imread(d + '/mr.png'); nrm = img['normal'] if 'normal' in img else cv2.imread(d + '/normal.png')   # 腋下補的面會在貼圖空白處多塗一塊膚色
    b1 = cv2.resize(base, (S, S), interpolation=cv2.INTER_AREA); hs = b1.astype(float); V = hs.max(2) / 255; Sa = (hs.max(2) - hs.min(2)) / np.maximum(hs.max(2), 1)
    y = pm[..., 1]; cloth = np.zeros((S, S)); trim = np.zeros((S, S), bool)
    if np.abs(zon).max() > .02:     # 腋下的指定範圍：在貼圖上再抹開一點（只在有面的地方平均），邊界是平滑的線
        zb = cv2.GaussianBlur(np.where(ok, zon, 0).astype(np.float32), (0, 0), 2.2 * S / 2048); zw = cv2.GaussianBlur(ok.astype(np.float32), (0, 0), 2.2 * S / 2048); zon = np.where(ok, zb / np.maximum(zw, 1e-4), 0)
    if uniform:
        cand = ok & (M[..., 6] < .3) & (M[..., 7] < .5) & (y > .29 * H) & (y < .87 * H); white = cand & (Sa < .17) & (V > .40)
        # 「這裡是球衣還是皮膚」：把像素丟進 3D 小格子，看附近白色（球衣）佔多少。
        # 上臂的像素先整批移到旁邊再算：手臂垂著時內側離球衣不到一公分，混在一起算，手臂內側會被塗成一塊一塊的白邊，身體側面也會冒出不該有的滾邊。
        # 取值用格子之間內插（不是取最近的格子），球衣的邊緣才是平滑的線，不是一格一格的鋸齒。
        pq = pm.copy(); pq[..., 0] += np.where(M[..., 8] > .5, np.where(pm[..., 0] > 0, .3, -.3), 0)
        vs = .006; lo = pq[ok].min(0) - .03; dim = np.ceil((pq[ok].max(0) + .03 - lo) / vs).astype(int); vx = lambda q: tuple(np.clip(((q - lo) / vs).astype(int), 0, dim - 1).T)
        tri = lambda F_, q: ndi.map_coordinates(F_, ((q - lo) / vs - .5).T, order=1, mode='nearest')
        A1, A0 = np.zeros(dim, np.float32), np.zeros(dim, np.float32); np.add.at(A0, vx(pq[cand]), 1); np.add.at(A1, vx(pq[white]), 1)
        fr_ = ndi.gaussian_filter(A1, 1.1) / np.maximum(ndi.gaussian_filter(A0, 1.1), 1e-6); frw = ndi.gaussian_filter(A1, 1.8) / np.maximum(ndi.gaussian_filter(A0, 1.8), 1e-6)
        cl = np.zeros((S, S), bool); cl[cand] = tri(fr_, pq[cand]) > .5; fw_ = np.zeros((S, S), np.float32); fw_[cand] = tri(frw, pq[cand])
        def force():     # 腋下：補上去的色塊、切口兩邊原本藏在縫裡的那圈，直接指定是球衣還是皮膚
            cl[ok & (zon > .5)] = True; cl[ok & (zon < -.5)] = False
            for u0_, v0_, u1_, v1_ in c.get('skin_uv', []): cl[int(v0_ * S):int(v1_ * S) + 1, int(u0_ * S):int(u1_ * S) + 1] = False
            for u0_, v0_, u1_, v1_ in c.get('cloth_uv', []): cl[int(v0_ * S):int(v1_ * S) + 1, int(u0_ * S):int(u1_ * S) + 1] = True
        force()
        # 滾邊（領口、袖口）：球衣靠近皮膚的那一圈；皮膚那側緊貼球衣的白邊雜點也併進來
        upb = cand & (y > .60 * H); cl |= upb & ~cl & (fw_ > .32); trim |= upb & cl & (fw_ < .92); force()
        trim[ok & (zon < -.5)] = False; zcl = ok & (zon > .5); trim[zcl] = zdl[zcl] < .012     # 腋下那圈球衣：滾邊只留貼著袖口的 1.2 公分
        for u0_, v0_, u1_, v1_ in c.get('cloth_uv', []) + c.get('skin_uv', []): trim[int(v0_ * S):int(v1_ * S) + 1, int(u0_ * S):int(u1_ * S) + 1] = False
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
                zs = ndi.gaussian_filter1d(np.interp(ys, ys[good], zs[good]), 4); zc = np.interp(y, ys, zs); trim |= cl & (nx > .35) & (pm[..., 0] * sg > .06) & (np.abs(pm[..., 2] - zc) < .021) & ~((zon > .3) & (y > c.get('pit_y', {}).get(sg, 9) - .012))
        c['hemY'] = float(np.nanmin(hem)); cloth = cl.astype(float); c['clothMask'] = cl
        # 布料改灰階並正規化亮度
        big = cv2.resize(cl.astype(np.float32), (2048, 2048), interpolation=cv2.INTER_LINEAR)
    er = cv2.erode(ok.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0; mask = np.where(cloth > 0, 255, 0).astype(np.uint8); mask = fillnear(mask, er); trm = np.where(trim & (cloth > 0), 255, 0).astype(np.uint8); trm = fillnear(trm, er)
    bs = cv2.resize(base, (S, S), interpolation=cv2.INTER_AREA).astype(np.float32)
    if uniform:
        if 'pit_skin' in c: wz = (np.clip((-zon - .1) / .6, 0, 1) * ok)[..., None]; bs = bs * (1 - wz) + np.asarray(c['pit_skin'], np.float32) * wz     # 手臂內側靠腋下那圈：抹成跟補的那片一樣的膚色（往外淡出），不然交界是一條鋸齒狀的色差
        fs = ok & (zon < -.5)
        if fs.any():
            good = ok & (cloth == 0) & (Sa > .25) & (V > .3) & (M[..., 8] > .5) & (M[..., 7] < .5); bad = fs & ~((Sa > .22) & (V > .3))
            if good.sum() > 200 and bad.any(): bs = np.where(bad[..., None], fillnear(bs, good), bs)
        gray = bs @ np.array([.114, .587, .299], np.float32); ref = np.percentile(gray[cloth > 0], 80); gray = np.clip(gray / ref * 236, 0, 255); gray = np.maximum(gray, 118); gray = np.where(ok & (zon > .5), 228, gray); mk = (mask > 60)[..., None]; bs = np.where(mk, gray[..., None], bs)
    rough = cv2.resize(mr, (S, S), interpolation=cv2.INTER_AREA)[..., 1].astype(np.float32); hair = ok & (M[..., 7] > .5) & (V < .30); rough = np.where(mask > 60, 215, np.clip(rough, 95, 235)); rough = np.where(hair, np.clip(rough, 150, 220), rough)
    if not uniform: rough = np.clip(rough, 150, 235)
    skin = ok & (mask < 60) & (Sa > .2) & (V > .3) & ~hair; rough = np.where(skin, np.clip(rough, 118, 165), rough); rough = fillnear(rough, er); bs = fillnear(bs, er)
    n1 = cv2.resize(nrm, (S, S), interpolation=cv2.INTER_AREA).astype(np.float32) / 127.5 - 1; n1 /= np.maximum(np.linalg.norm(n1, axis=2, keepdims=True), 1e-6)
    zk = np.clip((np.abs(zon) - .25) / .35, 0, 1)[..., None]; n1 = n1 * (1 - zk) + np.array([1., 0, 0], np.float32) * zk; n1 /= np.maximum(np.linalg.norm(n1, axis=2, keepdims=True), 1e-6)
    c.update(tbase=np.clip(bs, 0, 255).astype(np.uint8), tnorm=fillnear(((n1 + 1) * 127.5).clip(0, 255).astype(np.uint8), er), torm=np.dstack([trm, rough.astype(np.uint8), mask]))  # BGR：B=滾邊 G=粗糙 R=布料
    return c
if __name__ == '__main__':
    n = sys.argv[1]; c = textures(finish(build(n, False))); os.makedirs('out', exist_ok=True)
    cv2.imwrite('/tmp/t_base.png', c['tbase']); cv2.imwrite('/tmp/t_mask.png', c['torm'][..., 2]); cv2.imwrite('/tmp/t_rough.png', c['torm'][..., 1]); print('hem', c.get('hemY'))
    cv2.imwrite('/tmp/t_all.jpg', np.hstack([cv2.resize(x, (800, 800)) for x in (c['tbase'], cv2.cvtColor(c['torm'][..., 2], cv2.COLOR_GRAY2BGR), c['tnorm'])]))
