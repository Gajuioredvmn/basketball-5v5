# 動作清理：把腳對到共用骨架、固定踩地的腳、去除滑步，輸出 30fps 乾淨片段
from mo import *; from scipy.ndimage import gaussian_filter1d as gf, binary_closing, binary_opening, label
OFF[BI['LToe']] = [0, -.106, .100]; OFF[BI['RToe']] = [0, -.106, .100]
ANK, TOE_Y = .145, .039; HEEL = np.array([0, -.145, -.075]); TIPT = np.array([0, -.03, .11])
SRC_FEET = dict(cmu=('LeftFoot', 'LeftToeBase', 'RightFoot', 'RightToeBase'), jl=('LeftAnkle', 'LeftToe', 'RightAnkle', 'RightToe'), sm=('L_Ankle', 'L_Toe', 'R_Ankle', 'R_Toe'), my=('LeftFoot', 'LeftToeBase', 'RightFoot', 'RightToeBase'))
def unit(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def leg_ik(D, hips, side, tgt):
    """腳踝移到 tgt；膝蓋朝向以原本姿勢「髖→踝」那條線為準再跟著轉（目標偏很多時膝蓋不會翻面），腿快打直時用大腿正前方"""
    iu, il, ift = BI[side + 'UpLeg'], BI[side + 'Leg'], BI[side + 'Foot']; n = len(D); B = lambda v: np.broadcast_to(np.array(v, float), (n, 3))
    Ph = hips + qrot(D[:, 0], B(OFF[iu])); a, b = np.linalg.norm(OFF[il]), np.linalg.norm(OFF[ift]); Pk = Ph + qrot(D[:, iu], B(OFF[il])); Pa = Pk + qrot(D[:, il], B(OFF[ift])); d = tgt - Ph; ds = np.clip(np.linalg.norm(d, axis=1, keepdims=True), .15, (a + b) * .9985); dh = unit(d)
    u0 = unit(Pa - Ph); off = Pk - Ph; off = off - u0 * np.sum(off * u0, 1, keepdims=True); m0 = np.linalg.norm(off, axis=1, keepdims=True); w = np.clip((m0 / a - .03) / .10, 0, 1); w = w * w * (3 - 2 * w); z = qrot(D[:, iu], B([0, 0, 1])); z = unit(z - u0 * np.sum(z * u0, 1, keepdims=True)); pole = qrot(qbetween(u0, dh), unit(off) * w + z * (1 - w)); pole = unit(pole - dh * np.sum(pole * dh, 1, keepdims=True))
    x = (a * a - b * b + ds * ds) / (2 * ds); h = np.sqrt(np.maximum(a * a - x * x, 0))
    K = Ph + dh * x + pole * h; D = D.copy(); D[:, iu] = qnorm(qmul(qbetween(qrot(D[:, iu], B([0, -1, 0])), K - Ph), D[:, iu])); A = Ph + dh * ds; D[:, il] = qnorm(qmul(qbetween(qrot(D[:, il], B([0, -1, 0])), A - K), D[:, il])); return D
def runs(m):
    lb, n = label(m); return [(np.where(lb == i + 1)[0][0], np.where(lb == i + 1)[0][-1] + 1) for i in range(n)]
CAL = {}
def foot_cal(c, key):  # 同一位演員共用的腳底高度／腳掌角度校正
    if key in CAL: return CAL[key]
    A = SRC_FEET[c.src]; r = {}
    for s, fa, ft in (('L', A[0], A[1]), ('R', A[2], A[3])):
        a, t = c.J[fa], c.J[ft]; v = np.linalg.norm(np.gradient(gf(t, 2, axis=0), axis=0), axis=1) * c.fps; va = np.linalg.norm(np.gradient(gf(a, 2, axis=0), axis=0), axis=1) * c.fps; m = (v < .35) & (va < .4) & (t[:, 1] < np.percentile(t[:, 1], 40) + .02)
        if m.sum() < 10: m = v < np.percentile(v, 12)
        f = qrot(c.D[m, BI[s + 'Foot']], np.array([0, 0, 1.0])); u = qrot(c.D[m, BI[s + 'Foot']], np.array([1.0, 0, 0])); r[s] = (np.median(a[m, 1]), np.median(t[m, 1]), np.median(np.arcsin(np.clip(f[:, 1], -1, 1))), np.median(np.arcsin(np.clip(u[:, 1], -1, 1))))
    CAL[key] = r; return r
def clean(c, cal=None, a=0, b=None, vthr=.45, hthr=.045, lock=True, dy=0, minc=4, fps=30, flat=True):
    b = len(c.D) if b is None else b; D = c.D.copy()
    for k in range(D.shape[1]): D[:, k] = qnorm(gf(qcont(D[:, k]), 2.0 if BONES[k].endswith('Toe') else .9, axis=0))   # 去除單格雜訊（腳尖標記最容易跳）
    r = cal or foot_cal(c, c.name); A = SRC_FEET[c.src]; ank0 = np.mean([r['L'][0], r['R'][0]]); HJ = dict(cmu=('LeftUpLeg', 'RightUpLeg'), jl=('LeftHip', 'RightHip'), sm=('L_Hip', 'R_Hip'), my=('LeftUpLeg', 'RightUpLeg'))[c.src]; hips = (c.J[HJ[0]] + c.J[HJ[1]]) / 2 + qrot(D[:, 0], np.broadcast_to(np.array([0, -OFF[BI['LUpLeg']][1], 0]), (len(D), 3))); hips[:, 1] += ANK - ank0 + dy   # 以髖關節中心對位（各資料的骨盆原點不同）
    n = len(D); T, K = {}, {}; B = lambda v: np.broadcast_to(np.array(v, float), (n, 3))
    for s, ft in (('L', A[1]), ('R', A[3])):
        k = BI[s + 'Foot']
        if flat: D[:, k] = qmul(D[:, k], np.broadcast_to(qmul(qaxis([1, 0, 0], np.array(r[s][2])), qaxis([0, 0, 1], np.array(-r[s][3]))), (n, 4)))   # 腳掌踩平校正
        t = c.J[ft].copy(); t[:, 1] += TOE_Y - r[s][1] + dy; t = gf(t, .8, axis=0); v = np.linalg.norm(np.gradient(gf(t, 1.0, axis=0), axis=0), axis=1) * c.fps; sp = np.linalg.norm(np.gradient(gf(hips[:, [0, 2]], 6, axis=0), axis=0), axis=1) * c.fps; vt = vthr + .13 * sp
        m = (v < vt) & (t[:, 1] < TOE_Y + hthr); m |= (v < vt * 1.6) & (t[:, 1] < TOE_Y + hthr) & binary_closing(m, iterations=2); m = binary_closing(np.pad(m, 4), iterations=2)[4:-4]
        for x, y in runs(m):
            if y - x < minc and x > 0 and y < n: m[x:y] = False
        # 腳尖目標改由「來源腳踝」推算（各資料的腳掌長度不同，直接對腳尖會讓膝蓋硬彎）
        ak = gf(c.J[A[0] if s == 'L' else A[2]], .8, axis=0) + np.array([0, ANK - r[s][0] + dy, 0]); t = ak + qrot(D[:, k], B(OFF[BI[s + 'Toe']]))
        if lock:
            t2 = t.copy(); O = np.zeros((n, 3)); W = np.zeros(n)
            for x, y in runs(m):
                p = np.median(t[x:y], 0); p[1] = TOE_Y; seg = p - t[x:y]; O[x:y] = seg; W[x:y] = 1
                for q in range(1, 9):   # 前後 8 格平順銜接
                    w = .5 + .5 * np.cos(np.pi * q / 9)
                    if x - q >= 0 and w > W[x - q]: O[x - q] = seg[0] * w; W[x - q] = w
                    if y - 1 + q < n and w > W[y - 1 + q]: O[y - 1 + q] = seg[-1] * w; W[y - 1 + q] = w
            t2 += O; t = t2
        t[:, 1] = np.maximum(t[:, 1], TOE_Y - .002); T[s], K[s] = t, m
    for s in 'LR':
        k, kt = BI[s + 'Foot'], BI[s + 'Toe']; t = T[s]
        for _ in range(2):  # 腳跟不能穿地
            ank = t - qrot(D[:, k], B(OFF[kt])); hl = ank + qrot(D[:, k], B(HEEL)); pen = np.minimum(hl[:, 1], 0); L_ = np.linalg.norm(HEEL - OFF[kt]); ang = np.arcsin(np.clip(-pen / L_, 0, .6)); D[:, k] = qmul(D[:, k], qaxis([1, 0, 0], gf(ang, .8)))
        tp = t + qrot(D[:, kt], B(TIPT)); pen = np.minimum(tp[:, 1] - .012, 0); D[:, kt] = qmul(D[:, kt], qaxis([1, 0, 0], -np.arcsin(np.clip(-pen / .11, 0, .8))))
        ank = t - qrot(D[:, k], B(OFF[kt])); D = leg_ik(D, hips, s, ank)
    # 腿伸太直會搆不到腳 → 骨盆微降
    P = fkD(D, hips); need = np.zeros(n)
    for s in 'LR':
        e = (T[s] - qrot(D[:, BI[s + 'Foot']], B(OFF[BI[s + 'Toe']]))) - P[:, BI[s + 'Foot']]; need = np.maximum(need, np.where(K[s], np.maximum(0, -e[:, 1]), 0))
    if need.max() > .003:
        hips[:, 1] -= gf(np.maximum.reduce([need, np.roll(need, 1), np.roll(need, -1)]), 2) * 1.1
        for s in 'LR': D = leg_ik(D, hips, s, T[s] - qrot(D[:, BI[s + 'Foot']], B(OFF[BI[s + 'Toe']])))
    D, hips = D[a:b], hips[a:b]; ball = None if c.ball is None else c.ball[a:b].copy(); K = np.stack([K['L'][a:b], K['R'][a:b]], 1); st = max(1, int(round(c.fps / fps)))
    if ball is not None: ball[:, 1] += dy
    o = Clip(c.name, fps, D[::st], hips[::st], None if ball is None else ball[::st], None if c.contact is None else c.contact[a:b][::st], c.src); o.K = K[::st]; return o
def slide(c):  # 檢查：踩地時腳尖移動速度（公尺／秒）
    P = fkD(c.D, c.hips); r = []
    for i, s in enumerate('LR'):
        t = P[:, BI[s + 'Toe']]; v = np.linalg.norm(np.diff(t[:, [0, 2]], axis=0), axis=1) * c.fps; m = c.K[1:, i] & c.K[:-1, i]; r.append(v[m])
    r = np.concatenate(r); return (r.mean() if len(r) else 0, np.percentile(r, 95) if len(r) else 0, c.K.mean())
SUBC = {}
def cmu(n):
    f = glob.glob(f'{EXT}/cmu/data/**/{n}.bvh', recursive=True); return load_cmu(f[0])
def subject_cal(sub, clips, src='cmu'):  # 用同一位演員多個片段的「站穩」畫面校正腳底
    if sub in SUBC: return SUBC[sub]
    A = SRC_FEET[src]; acc = {'L': [], 'R': []}
    for c in clips:
        for s, fa, ft in (('L', A[0], A[1]), ('R', A[2], A[3])):
            a, t = c.J[fa], c.J[ft]; v = np.linalg.norm(np.gradient(gf(t, 2, axis=0), axis=0), axis=1) * c.fps; va = np.linalg.norm(np.gradient(gf(a, 2, axis=0), axis=0), axis=1) * c.fps; m = (v < .18) & (va < .18)
            f = qrot(c.D[m, BI[s + 'Foot']], np.array([0, 0, 1.0])); u = qrot(c.D[m, BI[s + 'Foot']], np.array([1.0, 0, 0])); acc[s].append(np.column_stack([a[m, 1], t[m, 1], np.arcsin(np.clip(f[:, 1], -1, 1)), np.arcsin(np.clip(u[:, 1], -1, 1))]))
    r = {}
    for s in 'LR':
        X = np.vstack(acc[s]); X = X[X[:, 0] < np.percentile(X[:, 0], 60) + .01]; r[s] = tuple(np.median(X, 0)); r[s] = r[s][:3] + (float(np.clip(r[s][3], -.12, .12)),)
    SUBC[sub] = r; return r
