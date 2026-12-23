# 動作資料最後一道修整：把關節一格之內突然翻轉的地方抹平（位置不變）
#  1 腿、腳、軀幹：只有幾格歪掉、之後又回來 → 直接用前後的姿勢補   2 四肢繞自己的軸轉太快 → 分散到前後幾格   3 手掌一格翻太多 → 前後幾格慢慢轉
from events import *
ang = lambda a, b: np.degrees(2 * np.arccos(np.clip(np.abs((a * b).sum(-1)), 0, 1)))
def steps(q): return ang(q[1:], q[:-1])
def qslerp(a, b, t):   # 真正等角速度的內插（角度大的時候，線性內插中間會特別快）
    d = np.sum(a * b, -1, keepdims=True); b = np.where(d < 0, -b, b); d = np.clip(np.abs(d), 0, 1); w = np.arccos(d); s = np.sin(w); k = s > 1e-4; s = np.where(k, s, 1); return qnorm(np.where(k, a * np.sin((1 - t) * w) / s + b * np.sin(t * w) / s, a * (1 - t) + b * t))
def excursion(q, th, mx=8):   # 區段 [i+1..j]：離開又回來
    g = steps(q); n = len(q); out = []; i = 0
    while i < len(g):
        if g[i] > th:
            for j in range(i + 1, min(len(g), i + mx + 1)):
                if g[j] > th * .55 and ang(q[i], q[j + 1]) < th * (1 + .12 * (j - i)): out.append((i, j + 1)); i = j; break
        i += 1
    return out
def ease(t): return t * t * (3 - 2 * t)
def groups(hit):
    out = []; u = 0
    while u < len(hit):
        v = u
        while v + 1 < len(hit) and hit[v + 1] - hit[v] <= 2: v += 1
        out.append((hit[u], hit[v] + 1)); u = v + 1
    return out
def spread(f, d, lim, n):   # 角度曲線：變太快的地方往前後幾格攤開
    f = f.copy(); k = 0
    for i0, i1 in groups(np.where(np.abs(d) > lim * 1.25)[0]): tot = abs(np.degrees(f[i1] - f[i0])); w = int(np.ceil(max(0, tot * 1.5 / lim - (i1 - i0)) / 2)); A, B = max(0, i0 - w), min(n - 1, i1 + w); t = np.arange(A, B + 1); f[t] = f[A] + (f[B] - f[A]) * ease((t - A) / max(1, B - A)); k += 1
    return f, k
def elbows(c, lim=20):   # 手肘繞著「肩膀到手腕」這條線突然跳到另一邊：分幾格轉過去，手的位置不動
    D = c.D; n = len(D); P = fkD(D, c.hips); k = 0
    for sd in 'LR':
        a, e, w = BI[sd + 'Arm'], BI[sd + 'ForeArm'], BI[sd + 'Hand']; u = P[:, w] - P[:, a]; L = np.linalg.norm(u, axis=1, keepdims=True); u = u / np.maximum(L, 1e-6); v = P[:, e] - P[:, a]; v = v - (v * u).sum(1, keepdims=True) * u; r = np.linalg.norm(v, axis=1); R = np.zeros((n, 3)); R[0] = v[0] / max(r[0], 1e-6); st = qbetween(u[:-1], u[1:])
        for i in range(n - 1): x = qrot(st[i], R[i]); x = x - (x @ u[i + 1]) * u[i + 1]; R[i + 1] = x / max(np.linalg.norm(x), 1e-6)
        s = np.arctan2((np.cross(R, v) * u).sum(1), (R * v).sum(1)); ok = r > .035
        if ok.sum() < 4: continue
        t = np.arange(n); s[ok] = np.unwrap(s[ok]); s2 = np.interp(t, t[ok], s[ok]); f, m = spread(s2, np.degrees(np.diff(s2)), lim, n)
        if not m: continue
        k += m; q = qaxis([0, 0, 1], 0 * s); h = (f - s2) / 2; q = np.concatenate([np.sin(h)[:, None] * u, np.cos(h)[:, None]], 1); D[:, a] = qnorm(qmul(q, D[:, a])); D[:, e] = qnorm(qmul(q, D[:, e]))
    c.D = D; return k
def soft(a):   # 真人小腿可以轉一點點（20 度內不動），再多就壓回來；翻過去的（>100 度）直接轉正
    b = np.abs(a); d = np.radians([20, 60, 100]); return np.sign(a) * np.where(b <= d[0], b, np.where(b <= d[1], d[0] + .2 * (b - d[0]), np.where(b < d[2], (d[0] + .2 * (d[1] - d[0])) * (d[2] - b) / (d[2] - d[1]), 0)))
def knees(c):   # 膝蓋骨永遠朝著膝蓋彎的方向：大腿、小腿繞自己軸的角度跟彎曲方向對齊（腿快打直時沿用前後彎曲時的相對角度）
    D = c.D; n = len(D); P = fkD(D, c.hips); k = 0; X = np.broadcast_to(np.array([1., 0, 0]), (n, 3)); unit = lambda x: x / np.maximum(np.linalg.norm(x, axis=1, keepdims=True), 1e-9)
    proj = lambda x, m: unit(x - (x * m).sum(1, keepdims=True) * m); sa = lambda x, y, m: np.arctan2((np.cross(x, y) * m).sum(1), (x * y).sum(1)); rot = lambda b, m, a: qnorm(qmul(np.concatenate([np.sin(a / 2)[:, None] * m, np.cos(a / 2)[:, None]], 1), D[:, b])); t = np.arange(n)
    for sd in 'LR':
        iu, il, ift = BI[sd + 'UpLeg'], BI[sd + 'Leg'], BI[sd + 'Foot']
        # 膝蓋往反方向折（過度伸直）：以「髖到腳踝」為軸翻回正面，髖和腳踝都不動
        u = unit(P[:, il] - P[:, iu]); v = unit(P[:, ift] - P[:, il]); cr = np.cross(u, v); s = np.linalg.norm(cr, axis=1); cn = unit(cr); bad = (np.abs(sa(proj(qrot(D[:, iu], X), u), cn, u)) > 1.75) & (s > .015)
        if bad.any():
            h = unit(P[:, ift] - P[:, iu]); w = P[:, il] - P[:, iu]; kn = P[:, iu] + 2 * (w * h).sum(1, keepdims=True) * h - w; u2 = unit(kn - P[:, iu]); v2 = unit(P[:, ift] - kn); D[bad, iu] = qnorm(qmul(qbetween(u, u2), D[:, iu]))[bad]; D[bad, il] = qnorm(qmul(qbetween(v, v2), D[:, il]))[bad]; u = np.where(bad[:, None], u2, u); v = np.where(bad[:, None], v2, v); cr = np.cross(u, v); s = np.linalg.norm(cr, axis=1); cn = unit(cr); k += 1
        a = sa(proj(qrot(D[:, iu], X), u), cn, u); ok = (s > .28) & (np.abs(a) < 1.57)
        if ok.sum() < 3: continue
        d = np.zeros(n); d[ok] = np.unwrap((a - soft(a))[ok]); d = np.interp(t, t[ok], d[ok]); k += int((np.abs(d) > .02).any()); D[:, iu] = rot(iu, u, d)
        tx = qrot(qbetween(u, v), proj(qrot(D[:, iu], X), u)); a = sa(proj(qrot(D[:, il], X), v), cn, v); d1 = np.where(ok, a - soft(a), 0); r = sa(tx, proj(qrot(rot(il, v, d1), X), v), v); r2 = np.interp(t, t[ok], np.unwrap(r[ok])); d = np.where(ok, d1, (r2 - r + np.pi) % (2 * np.pi) - np.pi); k += int((np.abs(d) > .02).any()); D[:, il] = rot(il, v, d)
    c.D = D; return k
def fix(c, name=''):
    D = c.D; n = len(D); rep = [0, 0, 0, 0]
    if n < 6: return rep
    knees(c); D = c.D
    P0 = fkD(D, c.hips)
    # 1
    for sd in 'LR':
        for b, th in (('UpLeg', 38), ('Leg', 38), ('Foot', 34), ('Toe', 60)):
            k, p = BI[sd + b], PARENT[BI[sd + b]]; q = qmul(qinv(D[:, p]), D[:, k]); tl = qmul(qinv(D[:, BI[sd + 'Foot']]), D[:, BI[sd + 'Toe']]) if b == 'Foot' else None
            for i, j in excursion(q, th):   # 只修「骨頭自己翻掉」的；真的在快速擺腿（下面的關節位置會移動）就不動
                t = np.linspace(0, 1, j - i + 1)[1:-1]; z = qslerp(np.broadcast_to(q[i], (len(t), 4)), np.broadcast_to(q[j], (len(t), 4)), t[:, None]); D2 = D[i + 1:j].copy(); D2[:, k] = qnorm(qmul(D[i + 1:j, p], z)); ch = {'UpLeg': 'Leg', 'Leg': 'Foot'}.get(b)
                if ch and np.abs(fkD(D2, c.hips[i + 1:j])[:, BI[sd + ch]] - P0[i + 1:j, BI[sd + ch]]).max() > .05: continue
                q[i + 1:j] = z; rep[0] += 1
            D[:, k] = qnorm(qmul(D[:, p], q))
            if tl is not None: D[:, BI[sd + 'Toe']] = qnorm(qmul(D[:, k], tl))
    for b, th in (('Spine', 26), ('Chest', 26), ('UpperChest', 26), ('Neck', 34), ('Head', 34)):
        k, p = BI[b], PARENT[BI[b]]; q = qmul(qinv(D[:, p]), D[:, k])
        for i, j in excursion(q, th): t = np.linspace(0, 1, j - i + 1)[1:-1]; q[i + 1:j] = qslerp(np.broadcast_to(q[i], (len(t), 4)), np.broadcast_to(q[j], (len(t), 4)), t[:, None]); rep[0] += 1
        D[:, k] = qnorm(qmul(D[:, p], q))
    c.D = D; rep[3] += elbows(c); D = c.D
    # 2 繞自己軸的扭轉
    for b, ch, lim in (('LArm', 'LForeArm', 24), ('RArm', 'RForeArm', 24), ('LForeArm', 'LHand', 24), ('RForeArm', 'RHand', 24), ('LUpLeg', 'LLeg', 20), ('RUpLeg', 'RLeg', 20), ('LLeg', 'LFoot', 20), ('RLeg', 'RFoot', 20)):
        k = BI[b]; ax = OFF[BI[ch]] / np.linalg.norm(OFF[BI[ch]]); a = qrot(D[:, k], np.broadcast_to(ax, (n, 3))); R = np.zeros((n, 4)); R[0] = D[0, k]; st = qbetween(a[:-1], a[1:])
        for i in range(n - 1): R[i + 1] = qnorm(qmul(st[i], R[i]))
        q = qmul(qinv(R), D[:, k]); ph = np.unwrap(2 * np.arctan2(q[:, :3] @ ax, q[:, 3]), period=2 * np.pi); d = np.degrees(np.diff(ph)); hit = np.where(np.abs(d) > lim * 1.25)[0]
        if not len(hit): continue
        f, m = spread(ph, d, lim, n); rep[1] += m
        h = f / 2; tw = np.concatenate([np.sin(h)[:, None] * ax, np.cos(h)[:, None]], 1); D[:, k] = qnorm(qmul(R, tw))
    # 3 手掌
    for sd in 'LR':
        k, p = BI[sd + 'Hand'], BI[sd + 'ForeArm']; q = qmul(qinv(D[:, p]), D[:, k])
        for _ in range(5):
            hit = np.where(steps(q) > 40)[0]
            if not len(hit): break
            for i0, i1 in groups(hit): tot = ang(q[i0], q[i1]); w = int(np.ceil(max(2, tot * 1.5 / 32 - (i1 - i0)) / 2)); A, B = max(0, i0 - w), min(n - 1, i1 + w); t = np.arange(A, B + 1); q[t] = qslerp(np.broadcast_to(q[A], (len(t), 4)).copy(), np.broadcast_to(q[B], (len(t), 4)).copy(), ease((t - A) / max(1, B - A))[:, None]); rep[2] += 1
        D[:, k] = qnorm(qmul(D[:, p], q))
    c.D = D; return rep
if __name__ == '__main__':
    import pickle, sys; ALL = pickle.load(open('/tmp/all2.pkl', 'rb')); tot = np.zeros(4, int); mv = 0
    def worst(D): L = locals_(D.copy()); return max(steps(L[:, k]).max() if len(L) > 1 else 0 for k in range(22))
    for e in ALL:
        c = e['c']; P0 = fkD(c.D, c.hips); w0 = worst(c.D); c.D = c.D.copy(); r = np.array(fix(c, e['name'])) + fix(c, e['name']); P1 = fkD(c.D, c.hips); tot += r; m = np.abs(P1 - P0)[:, [i for i in range(22)]].max(); mv = max(mv, m); w1 = worst(c.D)
        if w0 > 90 or m > .05: print(e['name'], r, f'最大一格 {w0:.0f}→{w1:.0f} 位置變 {m*100:.1f}cm')
    print('修', tot, '位置最多變', round(mv * 100, 1), 'cm')
