# 把「手臂和身體黏在一起」的那一段切開，補上手臂內側與身體側面的皮。
# Meshy 做出來的人是手臂垂在身體旁邊的，上臂有一半以上（肩關節往下 8～21 公分）跟身體是同一張皮：
# 手一舉起來，這張皮就被拉成一大片膜（像披風），怎麼調權重都救不了，因為那裡本來就沒有「手臂內側」和「腋下的身體側面」這兩塊面。
# 做法：沿著手臂（當成圓柱）和身體交界的那條線——前面的溝往下、繞過腋下縫的底、再從後面的溝往上——把網格劃開（頂點一分為二），
# 兩邊各補一片面封起來：一片是手臂內側，一片是身體側面。最上面留 apex 公分不劃，那裡就是腋窩頂。
import numpy as np, scipy.sparse as sp, scipy.sparse.csgraph as cg, cv2, heapq

def _merge(P):
    key = np.round(P * 20000).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); M = inv.max() + 1; Q = np.zeros((M, 3)); Q[inv] = P; rep = np.zeros(M, int); rep[inv] = np.arange(len(P)); return inv, M, Q, rep

def crotch(Q, T, js, jh):
    """從上往下切，手和身體第一次分開的高度（找不到回傳 None）"""
    n = len(Q); seedH = int(np.argmin(np.linalg.norm(Q - jh, axis=1))); seedB = int(np.argmin(np.linalg.norm(Q - np.array([0, js[1] - .45, .12]), axis=1))); ty = Q[T][:, :, 1].max(1)
    for Y in np.arange(js[1] + .03, js[1] - .6, -.005):
        t = T[ty < Y]
        if len(t) == 0: break
        A = sp.coo_matrix((np.ones(len(t) * 3), (np.r_[t[:, 0], t[:, 1], t[:, 2]], np.r_[t[:, 1], t[:, 2], t[:, 0]])), shape=(n, n)); _, lab = cg.connected_components(A, directed=False)
        if lab[seedH] != lab[seedB]: return Y
    return None

def _dijk(nb, cost_fn, src, dst, ok):
    D = {src: 0.}; prev = {}; H = [(0., src)]
    while H:
        d, u = heapq.heappop(H)
        if u == dst: break
        if d > D.get(u, 1e18): continue
        for v, l in nb[u]:
            if not ok(v) and v != dst: continue
            nd = d + cost_fn(u, v, l)
            if nd < D.get(v, 1e18): D[v] = nd; prev[v] = u; heapq.heappush(H, (nd, v))
    if dst not in prev and dst != src: return None
    p = [dst]
    while p[-1] != src: p.append(prev[p[-1]])
    return p[::-1]

def _zip(A, B, Q):
    """兩條從同一點出發的折線之間補三角形（像拉拉鍊）"""
    tris = []; i = j = 0
    while i < len(A) - 1 or j < len(B) - 1:
        if i == len(A) - 1: tris.append((A[i], B[j], B[j + 1])); j += 1
        elif j == len(B) - 1: tris.append((A[i], B[j], A[i + 1])); i += 1
        else:
            da = np.linalg.norm(np.asarray(Q[A[i + 1]]) - Q[B[j]]); db = np.linalg.norm(np.asarray(Q[A[i]]) - Q[B[j + 1]])
            if da <= db: tris.append((A[i], B[j], A[i + 1])); i += 1
            else: tris.append((A[i], B[j], B[j + 1])); j += 1
    return [t for t in tris if len(set(t)) == 3]

def _band(c):
    """貼圖下面加一條空白帶（高度是原圖的 1/16），補的面用的色塊都畫在這條帶子上；原本的貼圖座標跟著壓縮。回傳底色圖。
    （原本是在貼圖的空隙裡找位置，空隙太小時色塊只有幾個像素，重排貼圖後跟隔壁的顏色混在一起，腋下就出現白一塊紅一塊的條紋）"""
    if c.get('_band'): return c['img']['base']
    img = c.setdefault('img', {})
    for k, f in (('base', 'base.png'), ('mr', 'mr.png'), ('normal', 'normal.png')):
        im = img[k] if k in img else cv2.imread(c['dir'] + '/' + f); pad = np.zeros((im.shape[0] // 16, im.shape[1], im.shape[2]), im.dtype); pad[:] = (255, 128, 128) if k == 'normal' else (0, 200, 0) if k == 'mr' else (128, 128, 128); img[k] = np.vstack([im, pad])
    c['uv'] = c['uv'].copy(); c['uv'][:, 1] *= 16 / 17; c['_band'] = {}; return img['base']

def _block(c, kind, col=None, mr=None):
    """帶子上的一個色塊：kind＝skin（膚色）／cloth（球衣，遊戲裡再上隊色）。回傳 (u0, v0, 寬, 高)（貼圖座標）；同一個模型左右手共用"""
    B = c['_band']
    if kind in B: return B[kind]
    k = len(B); u0 = .03 + .12 * k; w = .09; v0 = 16 / 17 + .012; h = 1 / 17 - .024
    for nm, cl in (('base', col), ('mr', mr), ('normal', (255, 128, 128))):
        im = c['img'][nm]; H, W = im.shape[:2]; im[int((v0 - .008) * H):int((v0 + h + .008) * H), int((u0 - .012) * W):int((u0 + w + .012) * W)] = cl if cl is not None else (128, 128, 128)
    c.setdefault(kind + '_uv', []).append((u0 - .01, v0 - .006, u0 + w + .01, v0 + h + .006)); B[kind] = (u0, v0, w, h); return B[kind]

def _repaint(c, kind, col):
    """色塊換顏色"""
    u0, v0, w, h = c['_band'][kind]; im = c['img']['base']; H, W = im.shape[:2]; im[int((v0 - .008) * H):int((v0 + h + .008) * H), int((u0 - .012) * W):int((u0 + w + .012) * W)] = col

def _px(im, uv):
    """貼圖在 uv 附近 5×5 像素的中位數顏色"""
    H, W = im.shape[:2]; y = int(np.clip(uv[1] * H, 2, H - 3)); x = int(np.clip(uv[0] * W, 2, W - 3)); return np.median(im[y - 2:y + 3, x - 2:x + 3].reshape(-1, im.shape[2]), 0)

def _strip(Q, F, Bk, js, a, md, fw, Rarm, gap, inn, h=.016, H=.02, wb=.012, cl_=.012):
    """腋窩：把劃開的那條縫裡面補成一整片連續的皮——身體側面的牆 → 往上繞過腋窩頂 → 手臂內側的牆（像一個倒過來的 U）。
    F、Bk：切線的兩半（都從縫底 vb 往上到各自的頂端）。回傳 dict：
      P 頂點位置、T 三角形、sig 沿著 U 的位置（負＝身體那面、0＝腋窩頂、正＝手臂那面）、uu 前後方向 0～1、L 半長、
      bnd 邊界頂點 [(原頂點, 哪一側)]（+1 手臂那側的切口、-1 身體那側、0 兩端共用），前 len(bnd) 個頂點就是邊界"""
    import triangle as TR
    Ft, Bt = F[::-1], Bk[::-1]; pF = np.array([Q[v] for v in Ft]); pB = np.array([Q[v] for v in Bt])
    aF = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pF, axis=0), axis=1))]; aB = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pB, axis=0), axis=1))]; L = (aF[-1] + aB[-1]) / 2
    if L < .02 or aF[-1] < 1e-4 or aB[-1] < 1e-4: return None
    sF = aF / aF[-1] * L; sB = aB / aB[-1] * L; lip = lambda s_, sx, px: np.column_stack([np.interp(s_, sx, px[:, k]) for k in range(3)])
    wd = lambda s_: np.maximum(np.linalg.norm(lip(s_, sF, pF) - lip(s_, sB, pB), axis=1), .003)
    V2, bnd = [], []     # 邊界：逆時針——前頂端 → 身體側前緣往下 → 身體側縫底 → 身體側後緣往上 → 後頂端 → 手臂側後緣 → 手臂側縫底 → 手臂側前緣
    V2.append((-wd(np.array([0.]))[0] / 2, 0.)); bnd.append((Ft[0], 0))
    for i in range(1, len(Ft) - 1): V2.append((-wd(sF[i:i + 1])[0] / 2, -sF[i])); bnd.append((Ft[i], -1))
    V2.append((0., -L)); bnd.append((Ft[-1], -1))
    for i in range(len(Bt) - 2, 0, -1): V2.append((wd(sB[i:i + 1])[0] / 2, -sB[i])); bnd.append((Bt[i], -1))
    V2.append((wd(np.array([0.]))[0] / 2, 0.)); bnd.append((Bt[0], 0))
    for i in range(1, len(Bt) - 1): V2.append((wd(sB[i:i + 1])[0] / 2, sB[i])); bnd.append((Bt[i], 1))
    V2.append((0., L)); bnd.append((Ft[-1], 1))
    for i in range(len(Ft) - 2, 0, -1): V2.append((-wd(sF[i:i + 1])[0] / 2, sF[i])); bnd.append((Ft[i], 1))
    V2 = np.array(V2); n = len(V2); seg = np.column_stack([np.arange(n), (np.arange(n) + 1) % n]); sdl = np.array([sd for _, sd in bnd])
    # 皮膚和球衣的分界（身體那面、腋窩頂往下 cl_ 公分）：先在兩邊切口上各找一個最靠近這個高度的點，中間拉一條線當成固定的邊，三角形就不會跨過去
    cut = None; li = np.where((sdl < 0) & (V2[:, 0] < 0))[0]; ri = np.where((sdl < 0) & (V2[:, 0] > 0))[0]
    if cl_ is not None and len(li) and len(ri) and L > cl_ + .012:
        il = li[int(np.argmin(np.abs(V2[li, 1] + cl_)))]; ir = ri[int(np.argmin(np.abs(V2[ri, 1] + cl_)))]; m_ = max(1, int(np.ceil(np.linalg.norm(V2[ir] - V2[il]) / h))); mid = V2[il] + np.outer(np.arange(1, m_) / m_, V2[ir] - V2[il]); ids = [il] + list(range(n, n + len(mid))) + [ir]
        V2 = np.vstack([V2, mid]) if len(mid) else V2; seg = np.vstack([seg, np.column_stack([ids[:-1], ids[1:]])]); cut = (V2[il], V2[ir])
    try: r = TR.triangulate(dict(vertices=V2, segments=seg), 'pYYq25a%.8f' % (h * h * .45))
    except Exception: return None
    D = r['vertices']; T = r['triangles'].astype(np.int64)
    if len(D) < len(V2) or not np.allclose(D[:len(V2)], V2): return None
    cen2 = D[T].mean(1); cloth = np.zeros(len(T), bool) if cl_ is None else cen2[:, 1] < ((cut[0][1] + (cut[1][1] - cut[0][1]) * np.clip((cen2[:, 0] - cut[0][0]) / max(1e-6, cut[1][0] - cut[0][0]), 0, 1)) if cut else -cl_)
    zt, sg_ = D[:, 0], D[:, 1]; s_ = np.abs(sg_); w_ = wd(s_); u = np.clip(zt / w_ + .5, 0, 1); pf, pb = lip(s_, sF, pF), lip(s_, sB, pB)
    def cyl(p_):
        tt = (p_ - js) @ a; rv = p_ - js - np.outer(tt, a); return tt, np.arctan2(rv @ fw, rv @ md), np.linalg.norm(rv, axis=1)
    tf, ff, rf = cyl(pf); tb, fb, rb = cyl(pb); sgn = 1 if np.median(ff) > np.median(fb) else -1     # 哪一半在前面
    ff = np.where(sgn * ff < .12, sgn * .12, ff); fb = np.where(-sgn * fb < .12, -sgn * .12, fb)
    fi = ff + (fb - ff) * u; tt = tf + (tb - tf) * u; r0 = rf + (rb - rf) * u; Bm = np.sin(np.pi * u) ** 2; dirv = np.outer(np.cos(fi), md) + np.outer(np.sin(fi), fw)
    ra = r0 + (np.minimum(r0, Rarm(tt)) - r0) * Bm; Ap = js + np.outer(tt, a) + dirv * ra[:, None]                      # 手臂內側：貼著手臂這根圓柱
    Cp = pf + (pb - pf) * u[:, None]; tc_ = (Cp - js) @ a; mc = (Cp - js - np.outer(tc_, a)) @ md; Wp = Cp + np.outer(np.maximum(0, Rarm(tc_) + .004 - mc) * Bm, md)   # 身體側面：前後兩條切口之間拉直的一面牆（不低於手臂圓柱）
    sm_ = lambda e0, e1, x: (lambda q: q * q * (3 - 2 * q))(np.clip((x - e0) / (e1 - e0), 0, 1))
    Sh = js + np.outer(tt, a) + dirv * (ra + .004 * Bm)[:, None]; cT = 1 - sm_(0, .03, s_); W2 = Wp + (Sh - Wp) * cT[:, None]     # 靠近腋窩頂的地方，身體那面貼著手臂那面收攏
    k = sm_(-wb, wb, sg_); X = W2 + (Ap - W2) * k[:, None]
    lift = np.minimum(H, np.maximum(0, tt - .022)) * Bm * (1 - sm_(0, 2.5 * wb, s_)); X = X - np.outer(lift, a)                    # 腋窩頂往肩關節凹進去（中間最深）
    for i, (v, side) in enumerate(bnd): X[i] = np.asarray(Q[v]) + (md * gap * (-1 if side > 0 else 1) if (v in inn and side != 0) else 0)
    # 面的方向：手臂那面朝身體（+md）、身體那面朝手臂；兩面是同一片皮，方向一致，看手臂那面的就好
    tc3 = X[T].mean(1); nrm = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]]); arm_t = D[T][:, :, 1].mean(1) > wb * 1.5
    if arm_t.any() and (nrm[arm_t] @ md).sum() < 0: T = T[:, [0, 2, 1]]
    return dict(P=X, T=T, sig=sg_, uu=u, L=L, bnd=bnd, nb=n, cloth=cloth)

def torso_guess(t, med, rho, R0, tc):
    return (t > tc - .02) & (t < tc + .10) & (med > 1.6 * R0) & (rho < 3.2 * R0)

def unfuse(c, apex=.045, kcut=1.12, gap=.002, verbose=True, sides=('Left', 'Right'), dbg=None):
    m = c['meta']; IBM = np.array(m['ibm']).reshape(-1, 4, 4).transpose(0, 2, 1); G = np.linalg.inv(IBM); names = m['joints']; jp = {j: G[i][:3, 3] for i, j in enumerate(names)}; tex = _band(c); log = []
    for side in sides:
        sg = 1 if side == 'Left' else -1; P = c['pos']; I = c['idx'].reshape(-1, 3).astype(np.int64); N = len(P); inv, M, Q, rep = _merge(P); T = inv[I]
        js, je, jh = jp[side + 'Arm'], jp[side + 'ForeArm'], jp[side + 'Hand']; L = np.linalg.norm(je - js); a = (je - js) / L
        yc = crotch(Q, T, js, jh)
        if yc is None: log.append((side, '找不到分開的高度')); continue
        tc = (js[1] - yc) / max(.3, -a[1]); t = (Q - js) @ a; rad = (Q - js) - np.outer(t, a); rho = np.linalg.norm(rad, axis=1)
        md = np.array([-sg, 0, 0.]); md -= a * (md @ a); md /= np.linalg.norm(md); med = rad @ md; fw = np.cross(md, a); fw = fw if fw[2] > 0 else -fw; fz = rad @ fw     # md：朝身體；fz>0：手臂前側
        if tc - apex < .025: log.append((side, f'只黏了 {tc*100:.0f} 公分，不用切')); continue
        armj = [i for i, j in enumerate(names) if j.startswith(side) and ('Arm' in j or 'Hand' in j)]; wA = np.zeros(N)
        for k in range(4): wA += np.where(np.isin(c['jnt'][:, k], armj), c['wgt'][:, k], 0)
        A_ = wA[rep]; free = (A_ > .9) & (t > tc + .025) & (t < min(L - .02, tc + .11)); R0 = float(np.median(rho[free])) if free.sum() > 20 else .045
        Rc = R0 * kcut * (1 + .18 * np.clip((tc - t) / tc, 0, 1))
        # ---- 找手臂和身體的交界線：在「肩關節下 apex 公分到縫底」這一段，求把手臂和身體分開、總長最短的切線（最小割）。
        #      手臂外側一定是手臂、離手臂軸很遠的一定是身體，中間怎麼分由網格自己的形狀決定（最窄的那一圈就是交界） ----
        from scipy.sparse.csgraph import maximum_flow
        Bd = (t > apex) & (t < tc + .05) & (rho < 2.7 * R0); S0 = Bd & (((med < -.3 * R0) & (rho < 1.6 * R0)) | ((t > tc + .012) & (A_ > .9) & (rho < 1.35 * R0))); T0 = Bd & ((med > 1.9 * R0) | (rho > 2.3 * R0)) & ~S0
        if S0.sum() < 5 or T0.sum() < 5: log.append((side, '找不到確定是手臂／身體的點')); continue
        tb_ = Bd[T].all(1); Tb = T[tb_]; cen = Q[Tb].mean(1); ed = {}
        for k in range(3):
            u, v = Tb[:, k], Tb[:, (k + 1) % 3]; mid = (Q[u] + Q[v]) / 2; dl = np.linalg.norm(cen - mid, axis=1)
            for a_, b_, d_ in zip(u.tolist(), v.tolist(), dl.tolist()): key_ = (a_, b_) if a_ < b_ else (b_, a_); ed[key_] = ed.get(key_, 0) + d_
        bi = np.where(Bd)[0]; loc = -np.ones(M, int); loc[bi] = np.arange(len(bi)); nB = len(bi); SRC, SNK = nB, nB + 1; rows, cols, caps = [], [], []
        for (u, v), d_ in ed.items():
            rm = (rho[u] + rho[v]) / 2; rcm = (Rc[u] + Rc[v]) / 2; mm = (med[u] + med[v]) / 2; pen = (1 + 2.5 * min(2., max(0., rm / rcm - 1.25))) * (3 if mm < 0 else 1); cp = max(1, int(1000 * d_ * pen)); rows += [loc[u], loc[v]]; cols += [loc[v], loc[u]]; caps += [cp, cp]
        for v in np.where(S0)[0]: rows += [SRC, loc[v]]; cols += [loc[v], SRC]; caps += [10 ** 8, 0]
        for v in np.where(T0)[0]: rows += [loc[v], SNK]; cols += [SNK, loc[v]]; caps += [10 ** 8, 0]
        Gc = sp.csr_matrix((np.array(caps, np.int32), (rows, cols)), shape=(nB + 2, nB + 2)); mf = maximum_flow(Gc, SRC, SNK); res = Gc - mf.flow; res.data[res.data < 0] = 0; res.eliminate_zeros()
        reach = cg.breadth_first_order(res, SRC, directed=True, return_predecessors=False); lab = np.zeros(M, int); lab[bi] = 2; inS = reach[reach < nB]; lab[bi[inS]] = 1     # 1＝手臂側、2＝身體側、0＝不在這一段
        # 整理分區：沒連到「確定是身體」的身體小塊併回手臂；只靠一個點伸出去的尖角縮回去（不然交界線會分岔）
        Ab = sp.coo_matrix((np.ones(len(Tb) * 3), (np.r_[Tb[:, 0], Tb[:, 1], Tb[:, 2]], np.r_[Tb[:, 1], Tb[:, 2], Tb[:, 0]])), shape=(M, M)).tocsr()
        for it in range(6):
            tm_ = lab == 2; ncc, lb = cg.connected_components(Ab[tm_][:, tm_], directed=False); ti_ = np.where(tm_)[0]; good = np.unique(lb[T0[ti_]]); bad_ = ~np.isin(lb, good); lab[ti_[bad_]] = 1
            sm_ = lab == 1; ncc, lb = cg.connected_components(Ab[sm_][:, sm_], directed=False); si_ = np.where(sm_)[0]; good = np.unique(lb[S0[si_]]); bad2 = ~np.isin(lb, good); lab[si_[bad2]] = 2
            LT = lab[T]; pureS = ((LT == 1) | (LT == 0)).all(1) & (LT == 1).any(1); pureT = ((LT == 2) | (LT == 0)).all(1) & (LT == 2).any(1); hasS = np.zeros(M, bool); hasS[np.unique(T[pureS])] = True; hasT = np.zeros(M, bool); hasT[np.unique(T[pureT])] = True
            f1_ = (lab == 1) & ~hasS & ~S0; f2_ = (lab == 2) & ~hasT & ~T0
            if not (bad_.any() or bad2.any() or f1_.any() or f2_.any()): break
            lab[f1_] = 2; lab[f2_ & ~f1_] = 1
        mixed = ((lab[T] == 1).any(1)) & ((lab[T] == 2).any(1)); mt = np.where(mixed)[0]
        if len(mt) < 4: log.append((side, '手臂和身體沒有黏在一起的三角形')); continue
        # 交界線：手臂側、有碰到跨界三角形的頂點；相鄰兩點之間的邊是「兩個手臂點＋一個身體點」那種跨界三角形的邊
        le = set()
        for ti in mt:
            tr = [int(x) for x in T[ti]]; sv = [x for x in tr if lab[x] == 1]
            if len(sv) == 2: le.add((min(sv), max(sv)))
        adjl = {}
        for u, v in le: adjl.setdefault(u, []).append(v); adjl.setdefault(v, []).append(u)
        lipv = set(int(x) for ti in mt for x in T[ti] if lab[x] == 1)
        # 交界線可能不只一條：主要的一條是開口的（兩端都在腋窩頂），另外可能有小圈——手臂內側和身體側面之間多連了一根「柱子」，切斷它就是一個圈
        curves = []; seen = set(); bad = None
        for v0 in sorted(lipv):
            if v0 in seen: continue
            comp = [v0]; seen.add(v0); k_ = 0
            while k_ < len(comp):
                for w in adjl.get(comp[k_], []):
                    if w not in seen: seen.add(w); comp.append(w)
                k_ += 1
            deg = [len(adjl.get(v, [])) for v in comp]; e_ = [v for v, d_ in zip(comp, deg) if d_ == 1]
            if len(comp) < 3: continue     # 只有一條邊的小段：沒有可以拆的內點，留著不管
            if max(deg + [0]) > 2 or len(e_) not in (0, 2): bad = (len(comp), len(e_), max(deg + [0])); break
            st = e_[0] if e_ else comp[0]; p_ = [st]; sn = {st}
            while True:
                nx = [w for w in adjl[p_[-1]] if w not in sn]
                if not nx: break
                p_.append(nx[0]); sn.add(nx[0])
            if len(p_) != len(comp): bad = (len(comp), len(p_), -1); break
            curves.append(('chain' if e_ else 'loop', p_))
        chains = [c_ for k, c_ in curves if k == 'chain']
        if bad or not chains:
            log.append((side, f'交界線理不出來 {bad} 條數 {len(curves)}')); continue
        path = max(chains, key=len); vb = path[int(np.argmax(t[path]))]; inner = [v for k, c_ in curves for v in (c_[1:-1] if k == 'chain' else c_)]; pos_in_path = {v: i for i, v in enumerate(path)}; pf = path[:pos_in_path[vb] + 1]; pk = path[pos_in_path[vb]:]
        # 跨界的三角形歸身體那一側
        sideL = {}; tside = 1; inn = set(inner)     # 線的兩個端點不拆（切口在那裡收起來）
        for ti in mt:
            for x in T[ti]:
                if int(x) in inn: sideL[(int(ti), int(x))] = 1
        for ti in np.where((lab[T] == 1).any(1) & ~mixed)[0]:
            for x in T[ti]:
                if int(x) in inn: sideL[(int(ti), int(x))] = -1
        # 劃開：身體那一側的三角形改用複製的頂點；兩邊各往自己那邊退一點點，不要疊在同一個位置
        Pn, Nn, Un, Jn, Wn = [P], [c['nor']], [c['uv']], [c['jnt']], [c['wgt']]; I2 = I.copy(); dupo = {}; add = 0; P = P.copy(); moved = set()
        for (ti, v), s in sideL.items():
            for k in range(3):
                o = int(I[ti, k])
                if inv[o] != v: continue
                if s == tside:
                    if o not in dupo: dupo[o] = N + add; add += 1; Pn.append((P[o] + md * gap)[None]); Nn.append(c['nor'][o][None]); Un.append(c['uv'][o][None]); Jn.append(c['jnt'][o][None]); Wn.append(c['wgt'][o][None])
                    I2[ti, k] = dupo[o]
                else: moved.add(o)
        for o in moved: P[o] = P[o] - md * gap
        Pn[0] = P; base = N + add; newP, newSrc, newT, newTag, newK, newUV, newSig, newLoc, newGrp = [], [], [], [], [], [], [], [], []; newKey = {}; grpKey = {}
        cand = np.where((A_ > .9) & (t > tc + .02) & (t < tc + .09) & (med < 0))[0]
        if len(cand) < 5: cand = np.where((A_ > .9) & (t > tc))[0]
        uvc = c['uv'][rep[cand]]; px = tex[np.clip((uvc[:, 1] * tex.shape[0]).astype(int), 0, tex.shape[0] - 1), np.clip((uvc[:, 0] * tex.shape[1]).astype(int), 0, tex.shape[1] - 1)].astype(float); sk = rep[cand[int(np.argmin(np.linalg.norm(px - np.median(px, 0), axis=1)))]]
        c.setdefault('pit_skin', _px(tex, c['uv'][sk]));
        c.setdefault('pit_y', {})[sg] = float(Q[path[int(np.argmax(t[path]))]][1])
        bS = _block(c, 'skin', _px(tex, c['uv'][sk]), _px(c['img']['mr'], c['uv'][sk])); bC = _block(c, 'cloth', (236, 236, 236), (0, 215, 0))     # 手臂內側、腋窩＝膚色；身體側面＝球衣（遊戲裡上隊色）
        Rarm = lambda tt: R0 * (1 + .22 * np.clip((tc - tt) / tc, 0, 1)); XQ = {v: Q[v] for v in lipv}; nid = [0]; inn_ = set(inner)
        armrec = {int(inv[o]): int(o) for o in moved}; torrec = {int(inv[o]): int(d) for o, d in dupo.items()}
        def newpt(p_):
            nid[0] -= 1; XQ[nid[0]] = p_; return nid[0]
        def rec(key, p_, tag, kd, uvb, src, sig=None, loc=-1):
            """補面用的頂點：同一個點在膚色塊、球衣塊各有一份（貼圖座標不同），位置、法線共用"""
            if (key, kd) not in newKey:
                newKey[(key, kd)] = base + len(newP); b_ = bS if kd == 1 else bC; newP.append(np.asarray(p_, float)); newSrc.append(src); newTag.append(tag); newK.append(kd); newSig.append(sig); newLoc.append(loc); newGrp.append(grpKey.setdefault(key, len(grpKey)))
                newUV.append((b_[0] + (.1 + .8 * float(np.clip(uvb[0], 0, 1))) * b_[2], b_[1] + (.1 + .8 * float(np.clip(uvb[1], 0, 1))) * b_[3]))
            return newKey[(key, kd)]
        strip = None
        for ci, (kind, cv) in enumerate(curves):
            vb_ = cv[int(np.argmax(t[cv]))]
            if kind == 'chain' and cv is path:
                ib = cv.index(vb_); F = cv[:ib + 1][::-1]; Bk = cv[ib:]     # 都從底往上
                S_ = _strip(Q, F, Bk, js, a, md, fw, Rarm, gap, inn_, cl_=None) if len(F) >= 3 and len(Bk) >= 3 else None
                if S_ is not None:
                    strip = S_; sgm = S_['sig']; L_ = S_['L']
                    for tr, isc in zip(S_['T'], S_['cloth']):
                        kd = 2 if isc else 1     # 整片都是皮膚：球衣的袖口就是身體那側的切口，袖口裡面看到的是腋下、側胸的皮膚
                        newT.append(tuple(rec(('s', int(i)), S_['P'][i], 'a' if sgm[i] >= 0 else 't', kd, (S_['uu'][i], (sgm[i] + L_) / (2 * L_)), None, float(sgm[i]), int(i)) for i in tr))
                    continue
            for tag, off, want in (('a', -gap, md), ('t', gap, -md)):
                def nv(v):
                    p_ = XQ[v] + (md * off if (v in inn_ or v < 0) else 0); tt1 = float((p_ - js) @ a); ff1 = float(((p_ - js) - a * tt1) @ fw)
                    return rec(('o', ci, tag, v), p_, tag, 1 if tag == 'a' else 2, ((tt1 - apex) / max(.02, tc + .04 - apex), ff1 / (2.4 * R0) + .5), rep[v if v >= 0 else vb_])
                if kind == 'chain':
                    ib = cv.index(vb_); F = cv[:ib + 1][::-1]; Bk = cv[ib:]
                    if tag == 'a' and len(F) > 2 and len(Bk) > 2 and t[vb_] - max(t[F[-1]], t[Bk[-1]]) > .035:
                        te_ = max(t[F[-1]], t[Bk[-1]]) + .012; Mid = [vb_] + [newpt(js + a * tt + md * Rarm(tt)) for tt in np.linspace(t[vb_], te_, max(3, int((t[vb_] - te_) / .02)))[1:]]; tr = _zip(F, Mid, XQ) + _zip(Mid, Bk, XQ) + [(Mid[-1], F[-1], Bk[-1])]     # 手臂那片的中線鼓到圓柱面上
                    else: tr = _zip(F, Bk, XQ)
                else:
                    cen_ = newpt(np.mean([Q[v] for v in cv], 0)); tr = [(cen_, cv[i], cv[(i + 1) % len(cv)]) for i in range(len(cv))]     # 小圈：蓋一片
                for x in tr:
                    p0, p1, p2 = XQ[x[0]], XQ[x[1]], XQ[x[2]]; n = np.cross(p1 - p0, p2 - p0)
                    if n @ want < 0: x = (x[0], x[2], x[1])
                    newT.append(tuple(nv(v) for v in x))
        nP = np.array(newP); nT = np.array(newT, np.int64); grp = np.array(newGrp); loc = np.array(newLoc); sigv = np.array([np.nan if x is None else x for x in newSig]); isT = np.array(newTag) == 't'
        def pnorm(PP):     # 補的面的法線：同一個點的幾份共用（身體那片和手臂那片背對背，不混在一起）
            fn_ = np.cross(PP[nT[:, 1] - base] - PP[nT[:, 0] - base], PP[nT[:, 2] - base] - PP[nT[:, 0] - base]); g_ = np.zeros((grp.max() + 1, 3))
            for k in range(3): np.add.at(g_, grp[nT[:, k] - base], fn_)
            return (g_ / np.maximum(np.linalg.norm(g_, axis=1, keepdims=True), 1e-9))[grp]
        src = np.array([0 if x is None else x for x in newSrc])
        pos = np.vstack(Pn + [nP]); nor = np.vstack(Nn + [pnorm(nP)]); uv = np.vstack(Un + [np.array(newUV)]).astype(np.float32); jnt = np.vstack(Jn + [c['jnt'][src]]); wgt = np.vstack(Wn + [c['wgt'][src]]); idx = np.vstack([I2, nT])
        # 權重：黏住那一段原本是糊的。劃開後照「在路徑哪一側」重新分：手臂側只跟手臂，身體側不跟手臂（離腋窩頂 3 公分內保留原本的過渡）
        inv2, M2, Q2, rep2 = _merge(pos); T2 = inv2[I2]; t2 = (Q2 - js) @ a; r2 = (Q2 - js) - np.outer(t2, a); rho2 = np.linalg.norm(r2, axis=1); med2 = r2 @ md     # 分哪一側只看原本的面（補上去的那片把兩側連起來了，不能算）
        A2 = sp.coo_matrix((np.ones(len(T2) * 3), (np.r_[T2[:, 0], T2[:, 1], T2[:, 2]], np.r_[T2[:, 1], T2[:, 2], T2[:, 0]])), shape=(M2, M2)).tocsr()
        fz2 = r2 @ fw; eF, eB = (path[0], path[-1]) if fz[path[0]] > fz[path[-1]] else (path[-1], path[0]); lo2 = np.maximum(apex + .03, (t[eB] + (t[eF] - t[eB]) * np.clip(fz2 / (1.2 * R0) + .5, 0, 1)) + .01)
        reg = (t2 > lo2) & (t2 < tc + .03) & (rho2 < 2.4 * R0); sub = A2[reg][:, reg]; _, lab = cg.connected_components(sub, directed=False); ridx = np.where(reg)[0]
        cand2 = np.where(reg & (med2 < -.5 * R0) & (rho2 < 1.4 * R0))[0]     # 手臂外側的點（一定是手臂）
        isarm_v = np.zeros(M2, bool); ok_w = len(cand2) > 3
        if ok_w:
            lb = lab[np.searchsorted(ridx, cand2)]; u_, cn_ = np.unique(lb, return_counts=True); isarm_v[ridx[lab == u_[np.argmax(cn_)]]] = True
            ok_w = 0 < isarm_v[reg].mean() < .8
        isaj = np.isin(jnt, armj); va = isarm_v[inv2]; vr = reg[inv2] & ok_w; vr[base:] &= loc < 0     # 腋窩那片的權重另外給
        wa = np.where(isaj, wgt, 0); sa = wa.sum(1); f1 = vr & va & (sa > .02); wgt[f1] = wa[f1] / sa[f1, None]; f1b = vr & va & (sa <= .02)
        if f1b.any(): jnt[f1b, 0] = names.index(side + 'Arm'); wgt[f1b] = [1, 0, 0, 0]
        wt_ = np.where(isaj, 0, wgt); st = wt_.sum(1); f2 = vr & ~va & (st > .02); wgt[f2] = wt_[f2] / st[f2, None]; f2b = vr & ~va & (st <= .02)
        if f2b.any(): jnt[f2b, 0] = names.index('Spine'); wgt[f2b] = [1, 0, 0, 0]
        if strip is not None:
            # 腋窩那片：邊界上的點跟切口上同位置的點一模一樣（不然會裂開）；裡面的點＝最近的手臂側切口 × A ＋ 最近的身體側切口 × (1−A)，A 從身體那面的 0 平滑到手臂那面的 1
            nb = strip['nb']; bnd = strip['bnd']; tw = np.array([(armrec.get(v, rep[v]) if sd > 0 else torrec.get(v, rep[v]) if sd < 0 else rep[v]) if v in inn_ else rep[v] for v, sd in bnd]); sdv = np.array([sd for _, sd in bnd]); SP = strip['P']
            ia_ = np.where(sdv >= 0)[0]; it_ = np.where(sdv <= 0)[0]; iA = names.index(side + 'Arm'); iS = names.index('Spine')
            for r_ in np.where(loc >= 0)[0]:
                l_ = loc[r_]; R_ = base + r_
                if l_ < nb: jnt[R_] = jnt[tw[l_]]; wgt[R_] = wgt[tw[l_]]; continue
                na = tw[ia_[int(np.argmin(np.linalg.norm(SP[ia_] - SP[l_], axis=1)))]]; nt_ = tw[it_[int(np.argmin(np.linalg.norm(SP[it_] - SP[l_], axis=1)))]]; q = float(np.clip((sigv[r_] + .022) / .044, 0, 1)); Aw = q * q * (3 - 2 * q); d_ = {}
                wa_ = {int(j): float(w) for j, w in zip(jnt[na], wgt[na]) if j in armj and w > 0}; wt2 = {int(j): float(w) for j, w in zip(jnt[nt_], wgt[nt_]) if j not in armj and w > 0}
                if sum(wa_.values()) < .02: wa_ = {iA: 1.}
                if sum(wt2.values()) < .02: wt2 = {iS: 1.}
                for dd, k_ in ((wa_, Aw), (wt2, 1 - Aw)):
                    sm2 = sum(dd.values())
                    for j, w in dd.items(): d_[j] = d_.get(j, 0) + w / sm2 * k_
                top = sorted(d_.items(), key=lambda x: -x[1])[:4]; sm2 = sum(w for _, w in top); jnt[R_] = [top[i][0] if i < len(top) else 0 for i in range(4)]; wgt[R_] = [top[i][1] / sm2 if i < len(top) else 0 for i in range(4)]
        if ok_w:
            t_end = max(max(t[c_[0]], t[c_[-1]]) for c_ in chains); wt_top = np.clip((t2 - t_end - .004) / .035, 0, 1); wt_top = wt_top * wt_top * (3 - 2 * wt_top); patchA = np.zeros(M2, bool); patchA[inv2[base + np.where(~isT)[0]]] = True
            ra = Rarm(t2); selA = (isarm_v | patchA) & (med2 > 0) & (rho2 > ra) & (t2 > apex) & (t2 < tc + .03); k_ = 1 - wt_top * (1 - ra / np.maximum(rho2, 1e-6)); Q2n = Q2.copy(); Q2n[selA] = (js + np.outer(t2, a) + r2 * k_[:, None])[selA]
            lat = sg * Q2[:, 0]; tor_low = reg & ~isarm_v & (t2 > tc) & (np.abs(Q2[:, 2] - js[2]) < .06) & (lat > sg * js[0] - .16); xw_c = np.percentile(lat[tor_low], 85) if tor_low.sum() > 8 else sg * js[0] - .07; xw_a = sg * js[0] - .04
            xw = xw_a + (xw_c - xw_a) * np.clip((t2 - apex) / max(.02, tc - apex), 0, 1); patchT = np.zeros(M2, bool); patchT[inv2[base + np.where(isT)[0]]] = True
            selT = ((reg & ~isarm_v) | patchT) & ~patchA & (lat > xw) & (t2 > apex) & (t2 < tc + .03) & (rho2 < 2.4 * R0); nl = xw + (lat - xw) * (1 - .85 * wt_top); Q2n[selT, 0] = sg * nl[selT]
            selW = patchT & ~patchA & (lat < xw) & (t2 > apex) & (t2 < tc + .05); Q2n[selW, 0] = sg * (lat + (xw - lat) * wt_top)[selW]
            pos = Q2n[inv2] + (pos - Q2[inv2]); ch = np.zeros(M2, bool); ch[selA | selT | selW] = True
            # 動過的地方重算法線
            Tn = inv2[idx]; fn2 = np.cross(Q2n[Tn[:, 1]] - Q2n[Tn[:, 0]], Q2n[Tn[:, 2]] - Q2n[Tn[:, 0]]); vn = np.zeros((M2, 3)); To = inv2[I2]; fno = np.cross(Q2n[To[:, 1]] - Q2n[To[:, 0]], Q2n[To[:, 2]] - Q2n[To[:, 0]])
            for k in range(3): np.add.at(vn, Tn[:, k], fn2)
            vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-9); grow = ch.copy(); grow[np.unique(Tn[ch[Tn].any(1)])] = True; grow[inv2[base:]] = True
            # 切口附近三圈的法線再抹順：手一抬高，切口兩邊的面會折出一個角度，光影在那裡斷成一條鋸齒線
            An = sp.coo_matrix((np.ones(len(Tn) * 3), (np.r_[Tn[:, 0], Tn[:, 1], Tn[:, 2]], np.r_[Tn[:, 1], Tn[:, 2], Tn[:, 0]])), shape=(M2, M2)).tocsr(); An.data[:] = 1; rg = np.zeros(M2, bool); rg[inv2[np.where(lock_lip := np.r_[np.isin(inv, list(lipv)), np.ones(len(pos) - N, bool)])[0]]] = True
            for _ in range(3): rg = rg | (An @ rg.astype(np.float32) > 0)
            for _ in range(3):
                av = An @ vn; av /= np.maximum(np.linalg.norm(av, axis=1, keepdims=True), 1e-9); vn[rg] = vn[rg] * .45 + av[rg] * .55; vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-9)
            grow |= rg; mv = grow[inv2]; nor[mv] = vn[inv2][mv]
        pd = np.full(len(pos), .06, np.float32)
        pk = np.zeros(len(pos), np.uint8); lock = np.zeros(len(pos), bool); pz = np.zeros(len(pos), np.float32)     # pk：補面用哪個色塊（1 膚色 2 球衣）；lock：減面時不准動（切口和腋窩那片）；pz：貼圖分類時一定算球衣（+1）／一定算皮膚（-1）
        if 'pk' in c: pk[:N] = c['pk']; lock[:N] = c['lock']; pz[:N] = c['pz']; pd[:N] = c['pd']
        if ok_w:
            zt = selT & ~patchT & ~patchA; za = isarm_v & ~patchA & ~patchT & (med2 > .3 * ra) & (t2 > lo2) & (t2 < tc + .03) & (rho2 < 1.9 * R0)
            # 沒黏在一起、但手臂垂著時互相蓋住的地方：原始貼圖在這裡常常是亂的（身體側面印到手臂的膚色、手臂內側印到球衣的白色）
            aw2 = np.where(np.isin(jnt, armj), wgt, 0).sum(1)[rep2]; own = ~patchA & ~patchT; lowr = (t2 > tc - .02) & (t2 < min(L - .03, tc + .16))
            za |= own & (aw2 > .9) & lowr & (med2 > .25 * rho2) & (rho2 < 1.7 * R0)
            zt |= own & (aw2 < .05) & lowr & (med2 > 0) & (rho2 < 2.3 * R0) & (vn @ md < -.2)
            la = np.zeros(M2, bool); la[inv2[[armrec[v] for v in inn_ if v in armrec]]] = True; lt = np.zeros(M2, bool); lt[inv2[[torrec[v] for v in inn_ if v in torrec]]] = True
            for _ in range(3): la = la | ((A2 @ la.astype(np.float32) > 0) & (aw2 > .45))     # 手臂那側往外三圈（只走手臂的點）
            for _ in range(2): lt = lt | ((A2 @ lt.astype(np.float32) > 0) & (aw2 < .45) & ~la)     # 身體那側往外兩圈（不准跨到手臂上：切口兩端是共用的點，會從那裡漏過去，手臂上就多一小塊球衣色）
            # 腋窩那片的膚色：取切口旁邊手臂內側的顏色（那裡的貼圖本來就比手臂外側暗一點；用手臂外側的顏色，深膚色的球員腋下會白一塊）
            oo = np.full(M2, -1); oo[inv2[:N]] = np.arange(N); zs = oo[za | la]; zs = zs[zs >= 0]
            if len(zs) > 20:
                uz = c['uv'][zs]; pxz = tex[np.clip((uz[:, 1] * tex.shape[0]).astype(int), 0, tex.shape[0] - 1), np.clip((uz[:, 0] * tex.shape[1]).astype(int), 0, tex.shape[1] - 1)].astype(float); mxz = pxz.max(1); okz = ((mxz - pxz.min(1)) / np.maximum(mxz, 1) > .18) & (mxz > 50) & (mxz < 242) & (pxz[:, 2] > pxz[:, 1] * 1.06) & (pxz[:, 1] > pxz[:, 0] * 1.04)
                if okz.sum() > 20:
                    c.setdefault('_skc', []).append(np.median(pxz[okz], 0)); col_ = np.mean(c['_skc'], 0) * .6 + np.asarray(_px(tex, c['uv'][sk]), float) * .4; c['pit_skin'] = col_; _repaint(c, 'skin', col_)
            zv = np.zeros(M2, np.float32); zv[zt | lt] = 1; zv[za | la] = -1; fixz = zv != 0; deg = np.maximum(np.asarray(A2.sum(1)).ravel(), 1)
            for _ in range(4): zv = np.where(fixz, zv, (A2 @ zv) / deg)     # 往外淡出兩三圈
            pz[:base] = np.where(np.abs(zv[inv2[:base]]) > .02, zv[inv2[:base]], pz[:base])
            To_ = inv2[I2]; eu = np.r_[To_[:, 0], To_[:, 1], To_[:, 2]]; ev = np.r_[To_[:, 1], To_[:, 2], To_[:, 0]]; W2 = sp.coo_matrix((np.linalg.norm(Q2[eu] - Q2[ev], axis=1) + 1e-6, (eu, ev)), shape=(M2, M2)).tocsr(); src_ = np.unique(inv2[[torrec[v] for v in inn_ if v in torrec]])
            if len(src_): dd = cg.dijkstra(W2, directed=False, indices=src_, min_only=True, limit=.06); pd[:base] = np.minimum(pd[:base], np.where(np.isfinite(dd[inv2[:base]]), dd[inv2[:base]], .06))
        pk[base:] = newK; lock[base:] = True; lock[:N] |= np.isin(inv, list(lipv)); lock[N:base] = True
        c['pos'], c['nor'], c['uv'], c['jnt'], c['wgt'] = pos, nor, uv, jnt, wgt; c['idx'] = idx.astype(np.uint32).ravel(); c['meta'] = dict(m, n=len(pos)); m = c['meta']; c['pk'], c['lock'], c['pz'], c['pd'] = pk, lock, pz, pd
        log.append((side, f'原本黏到肩關節下 {tc*100:.0f} 公分、手臂半徑 {R0*100:.1f}；劃開 {len(curves)} 條線（主線 {len(path)} 個頂點），補 {len(nT)} 個三角形（腋窩那片 {0 if strip is None else len(strip['T'])}）；手臂側改權重 {int(f1.sum())}、身體側 {int(f2.sum())}'))
        if dbg is not None: dbg[side] = dict(path=[Q[v] for v in path], js=js, a=a, md=md, fw=fw, tc=tc, R0=R0)
    if verbose:
        for r in log: print('  腋下', c.get('name'), *r)
    if 'pk' not in c or len(c['pk']) != len(c['pos']):
        o_ = c.get('pk', np.zeros(0, np.uint8)); pk = np.zeros(len(c['pos']), np.uint8); pk[:len(o_)] = o_; ol = c.get('lock', np.zeros(0, bool)); lk = np.zeros(len(c['pos']), bool); lk[:len(ol)] = ol; oz = c.get('pz', np.zeros(0, np.float32)); pz = np.zeros(len(c['pos']), np.float32); pz[:len(oz)] = oz; od = c.get('pd', np.zeros(0, np.float32)); pd = np.full(len(c['pos']), .06, np.float32); pd[:len(od)] = od; c['pk'], c['lock'], c['pz'], c['pd'] = pk, lk, pz, pd
    c['armpit'] = log; return c

def check(c):
    m = c['meta']; IBM = np.array(m['ibm']).reshape(-1, 4, 4).transpose(0, 2, 1); G = np.linalg.inv(IBM); jp = {j: G[i][:3, 3] for i, j in enumerate(m['joints'])}; inv, M, Q, rep = _merge(c['pos']); T = inv[c['idx'].reshape(-1, 3).astype(np.int64)]; out = []
    for side in ('Left', 'Right'):
        js = jp[side + 'Arm']; yc = crotch(Q, T, js, jp[side + 'Hand']); out.append(round((js[1] - yc) * 100) if yc else -1)
    E = np.sort(np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); u, cn = np.unique(E, axis=0, return_counts=True); return out, int((cn == 1).sum()), int((cn > 2).sum())

if __name__ == '__main__':
    import sys; sys.path.insert(0, '/home/claude/work/chars'); from char import load
    for n in sys.argv[1:]:
        c = load(n); n0 = len(c['pos']); b0 = check(c); unfuse(c); b1 = check(c); print(f'   {n}: 黏到肩關節下（左,右公分）{b0[0]} → {b1[0]}；破洞的邊 {b0[1]} → {b1[1]}；三面共用的邊 {b0[2]} → {b1[2]}；頂點 {n0} → {len(c["pos"])}')
