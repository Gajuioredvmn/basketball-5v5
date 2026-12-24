# 把 Meshy 球員模型整理成遊戲用：T 字姿勢骨架、手指骨頭、前臂扭轉、隊服遮罩
import numpy as np, json, ctypes, cv2, sys, os
sys.path.insert(0, '/home/claude/work/mo'); from mo import qmul, qinv, qrot, qbetween, qaxis, qnorm, BONES, PARENT, BI
L = ctypes.CDLL('/home/claude/work/chars/uvrast.so'); fp = np.ctypeslib.ndpointer(np.float32, flags='C'); up = np.ctypeslib.ndpointer(np.uint32, flags='C'); ip = np.ctypeslib.ndpointer(np.int32, flags='C'); bp = np.ctypeslib.ndpointer(np.uint8, flags='C')
L.rast.argtypes = [ctypes.c_int, up, fp, fp, ctypes.c_int, ctypes.c_int, ctypes.c_int, fp, bp]; L.geod.argtypes = [ctypes.c_int, ip, ip, fp, ip, ctypes.c_int, fp]
MESHY = dict(Hips='Hips', Spine='Spine02', Chest='Spine01', UpperChest='Spine', Neck='neck', Head='Head', LShoulder='LeftShoulder', LArm='LeftArm', LForeArm='LeftForeArm', LHand='LeftHand', RShoulder='RightShoulder', RArm='RightArm', RForeArm='RightForeArm', RHand='RightHand', LUpLeg='LeftUpLeg', LLeg='LeftLeg', LFoot='LeftFoot', LToe='LeftToeBase', RUpLeg='RightUpLeg', RLeg='RightLeg', RFoot='RightFoot', RToe='RightToeBase')
FING = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']
XB = BONES + [s + 'ForeTw' for s in 'LR'] + [s + f + str(k) for s in 'LR' for f in FING for k in (1, 2)]   # 22＋2＋20＝44 根
XP = PARENT + [BI['LForeArm'], BI['RForeArm']]
for s in 'LR':
    for f in FING: XP += [BI[s + 'Hand'], len(XP)]
XI = {b: i for i, b in enumerate(XB)}
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def load(n):
    d = f'/home/claude/work/chars/raw/{n}'; m = json.load(open(d + '/meta.json')); N = m['n']
    r = lambda f, t: np.fromfile(f'{d}/{f}.bin', t)
    return dict(name=n, dir=d, meta=m, pos=r('pos', np.float32).reshape(N, 3).astype(float), nor=r('nor', np.float32).reshape(N, 3).astype(float), uv=r('uv', np.float32).reshape(N, 2), idx=r('idx', np.uint32), jnt=r('jnt', np.uint32).reshape(N, 4), wgt=r('wgt', np.float32).reshape(N, 4).astype(float))
def build(n, verbose=True, nofing=False):
    c = load(n)
    if os.environ.get('ARMPIT', '1') != '0' and n != 'ms':   # 把手臂和身體黏在一起的那段切開（說明見 armpit.py）
        import armpit; armpit.unfuse(c, verbose=True)
    P, m = c['pos'], c['meta']; N = len(P); IBM = np.array(m['ibm']).reshape(-1, 4, 4).transpose(0, 2, 1); G = np.linalg.inv(IBM); jp = {j: G[i][:3, 3] for i, j in enumerate(m['joints'])}
    J = np.array([jp[MESHY[b]] for b in BONES]); W = np.zeros((N, len(BONES))); jm = {i: BONES.index(b) for i, j in enumerate(m['joints']) for b in [k for k, v in MESHY.items() if v == j]}
    jm.update({m['joints'].index('head_end'): BI['Head'], m['joints'].index('headfront'): BI['Head']})
    for k in range(4): np.add.at(W, (np.arange(N), [jm[x] for x in c['jnt'][:, k]]), c['wgt'][:, k])
    W /= W.sum(1, keepdims=True)
    if n in ('ch1', 'ch2'):   # 兩腳併攏的模型：左右鞋子分開，剪掉黏在一起的三角形
        H_ = P[:, 1].max(); low = P[:, 1] < .3 * H_
        for b in ('UpLeg', 'Leg', 'Foot', 'Toe'):
            l, r = BI['L' + b], BI['R' + b]; t = W[:, l] + W[:, r]; lf = P[:, 0] > 0; W[:, l] = np.where(low, np.where(lf, t, 0), W[:, l]); W[:, r] = np.where(low, np.where(lf, 0, t), W[:, r])
        T_ = c['idx'].reshape(-1, 3); x = P[T_][:, :, 0]; y = P[T_][:, :, 1].max(1); keep = ~((x.max(1) > 0) & (x.min(1) <= 0) & (y < .3 * H_)); print(n, '剪掉', int((~keep).sum())); c['idx'] = T_[keep].ravel().copy()
    # ---- 網格連通圖（合併同位置頂點） ----
    key = np.round(P * 20000).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); M = inv.max() + 1; Q = np.zeros((M, 3)); Q[inv] = P; T = inv[c['idx']].reshape(-1, 3)
    E = np.unique(np.sort(np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0); E = E[E[:, 0] != E[:, 1]]; E2 = np.vstack([E, E[:, ::-1]]); o = np.argsort(E2[:, 0], kind='stable'); E2 = E2[o]; st = np.zeros(M + 1, np.int32); np.add.at(st, E2[:, 0] + 1, 1); st = np.cumsum(st).astype(np.int32); adj = E2[:, 1].astype(np.int32).copy(); ln = np.linalg.norm(Q[E2[:, 0]] - Q[E2[:, 1]], axis=1).astype(np.float32)
    def geo(seeds): d = np.zeros(M, np.float32); L.geod(M, st, adj, ln, np.asarray(seeds, np.int32), len(seeds), d); return d
    WQ = np.zeros((M, len(BONES))); WQ[inv] = W
    XW = np.zeros((N, len(XB))); XW[:, :22] = W; XJ = np.zeros((len(XB), 3)); XJ[:22] = J
    A = np.tile([0, 0, 0, 1.0], (len(XB), 1))      # A：T 字姿勢 → 模型原始姿勢 的旋轉
    info = {}
    for s, sg in (('L', 1), ('R', -1)):
        ax = np.array([sg, 0, 0.0]); ia, ifo, ih = BI[s + 'Arm'], BI[s + 'ForeArm'], BI[s + 'Hand']
        hv = np.where(WQ[:, ih] > .5)[0]; wrist = J[ih]
        if nofing:   # 工作人員、吉祥物：不拆手指
            fr = lambda v: v / np.linalg.norm(v); d_arm = J[ifo] - J[ia]; d_fore = J[ih] - J[ifo]; flat = np.array([d_arm[0], d_arm[1], 0]); R1 = qaxis([0, 0, 1.0], np.arctan2(flat[1] * sg, flat[0] * sg)); Ra = qmul(qbetween(qrot(R1, ax), fr(d_arm)), R1); Rf = qmul(qbetween(fr(d_arm), fr(d_fore)), Ra)
            A[ia], A[ifo], A[ih] = Ra, Rf, Rf; c.setdefault('twist', {})[s] = 0.0; c.setdefault('fing', {})[s] = None; info[s] = (0, 0, 0); continue
        d0 = geo([hv[np.argmin(np.linalg.norm(Q[hv] - wrist, axis=1))]])
        # 找 5 個指尖：手掌區域裡、離手腕測地距離的區域最大值
        cand = hv[np.argsort(-d0[hv])]; scale = d0[hv].max()
        for sup, rr in ((.22, .28), (.18, .22), (.15, .18), (.12, .14), (.10, .11), (.08, .09), (.065, .07)):
            tips = []; used = np.zeros(M, bool)
            for v in cand:
                if used[v] or d0[v] < .45 * scale: continue
                nb = geo([v]); near = np.where(nb < scale * rr)[0]
                if (d0[near] <= d0[v] + 1e-4).all(): tips.append((v, nb))
                used[near[nb[near] < scale * sup]] = True
                if len(tips) >= 7: break
            if len(tips) >= 5: break
        tp = np.array([Q[v] for v, _ in tips]); hand_dir = np.mean([Q[v] - wrist for v, _ in sorted(tips, key=lambda x: -d0[x[0]])[:3]], 0); hand_dir /= np.linalg.norm(hand_dir)
        # 拇指：離手腕最近、和其他手指方向差最多的那根
        ang = [np.degrees(np.arccos(np.clip(np.dot((Q[v] - wrist) / np.linalg.norm(Q[v] - wrist), hand_dir), -1, 1))) for v, _ in tips]
        fw = np.array([0, 0, 1.0]); fw = fw - hand_dir * fw.dot(hand_dir); fw /= np.linalg.norm(fw)
        th = max(range(len(tips)), key=lambda i: np.dot(Q[tips[i][0]] - wrist, fw) + (.03 if ang[i] > 18 else 0)); rest = sorted([i for i in range(len(tips)) if i != th], key=lambda i: -np.dot(Q[tips[i][0]] - wrist, hand_dir))[:4]   # 四指＝沿著手掌方向伸得最遠的四個（指縫、指節上的假指尖比較短，會被排掉）
        info[s] = (len(tips), sup, [round(float(d0[v]), 3) for v, _ in tips], [round(a) for a in ang], th)
        tdir = Q[tips[th][0]] - wrist; rest.sort(key=lambda i: np.linalg.norm(Q[tips[i][0]] - Q[tips[th][0]])); rest = rest[:4]; fl = [th] + rest
        # 原始姿勢各段方向
        d_arm = J[ifo] - J[ia]; d_fore = J[ih] - J[ifo]
        fr = lambda v: v / np.linalg.norm(v)
        flat = np.array([d_arm[0], d_arm[1], 0]); R1 = qaxis([0, 0, 1.0], np.arctan2(flat[1] * sg, flat[0] * sg)); Ra = qmul(qbetween(qrot(R1, ax), fr(d_arm)), R1)
        Rf = qmul(qbetween(fr(d_arm), fr(d_fore)), Ra); mid = Q[tips[rest[1]][0]] * .5 + Q[tips[rest[2]][0]] * .5 - wrist
        palm = np.mean([Q[tips[i][0]] for i in rest], 0) - wrist; Rh = qmul(qbetween(fr(d_fore), fr(palm)), Rf)
        # 拇指方向（垂直手掌軸的分量）對到 T 字姿勢的「正前方偏下」
        loc = qrot(qinv(Rh), tdir); tw = np.arctan2(-loc[1], loc[2]); want = np.radians(18)   # 拇指約在前方偏下 18 度
        tw = np.arctan2(np.sin(tw - want), np.cos(tw - want)); info[s] += (round(np.degrees(tw)),)
        c.setdefault('twist', {})[s] = tw
        A[ia], A[ifo], A[ih] = Ra, Rf, Rh
        c.setdefault('fing', {})[s] = (fl, tips, Q, d0, scale)
    c.update(W=W, J=J, A=A, XW=XW, XJ=XJ, inv=inv, Q=Q, geo=geo, T=T); c['info'] = info
    if verbose: print(n, info)
    return c
def finish(c):
    P, nor, J, A, W, XW, XJ, inv, Q = c['pos'], c['nor'], c['J'], c['A'], c['W'], c['XW'], c['XJ'], c['inv'], c['Q'].copy()
    fr = lambda v: v / np.linalg.norm(v, axis=-1, keepdims=True)
    for s, sg in (('L', 1), ('R', -1)):
        ia, ifo, ih = BI[s + 'Arm'], BI[s + 'ForeArm'], BI[s + 'Hand']; el, wr = J[ifo], J[ih]; axb = fr(wr - el); ln = np.linalg.norm(wr - el); tw = c['twist'][s]
        t = ((P - el) @ axb) / ln; infl = np.clip((W[:, ifo] + W[:, ih]) * 1.5, 0, 1)
        ang = -tw * sg * np.where(W[:, ih] > .5, 1, sm(.12, .97, t)) * infl     # 前臂逐段轉回，讓拇指朝前
        q = qaxis(np.broadcast_to(axb, (len(P), 3)) if False else axb, np.zeros(1)); ca, sa = np.cos(ang)[:, None], np.sin(ang)[:, None]
        rot = lambda v: v * ca + np.cross(np.broadcast_to(axb, v.shape), v) * sa + axb * ((v @ axb)[:, None]) * (1 - ca)
        P2 = el + rot(P - el); n2 = rot(nor); m = infl > 0; P = np.where(m[:, None], P2, P); nor = np.where(m[:, None], n2, nor)
    c['pos'], c['nor'] = P, nor; Q[inv] = P
    for s, sg in (('L', 1), ('R', -1)):
        ifo, ih = BI[s + 'ForeArm'], BI[s + 'Hand']; el, wr = J[ifo], J[ih]; axb = fr(wr - el); ln = np.linalg.norm(wr - el)
        if c['fing'][s] is None:
            A[XI[s + 'ForeTw']] = A[ifo]; XJ[XI[s + 'ForeTw']] = el + (wr - el) * .5; t = ((P - el) @ axb) / ln; wt = XW[:, ifo] * sm(.15, .95, t); XW[:, XI[s + 'ForeTw']] = wt; XW[:, ifo] -= wt
            for f in FING:
                for q in '12': XJ[XI[s + f + q]] = wr; A[XI[s + f + q]] = A[ih]
            continue
        fl, tips, _, d0, scale = c['fing'][s]; wh = XW[:, ih].copy(); NB = np.stack([tips[f][1] for f in fl], 1)[inv]
        Ls = np.array([.30, .40, .43, .40, .33]) * scale; rel = NB / Ls; best = rel.argmin(1); A[XI[s + 'ForeTw']] = A[ifo]; XJ[XI[s + 'ForeTw']] = el + (wr - el) * .5
        t = ((P - el) @ axb) / ln; wt = XW[:, ifo] * sm(.15, .95, t); XW[:, XI[s + 'ForeTw']] = wt; XW[:, ifo] -= wt
        for k, f in enumerate(FING):
            m = best == k; r = rel[:, k]; w2 = np.where(m, sm(.64, .46, r), 0) if False else np.where(m, 1 - sm(.46, .64, r), 0); w1 = np.where(m, 1 - sm(.82, 1.04, r), 0) - w2
            a, b = XI[s + f + '1'], XI[s + f + '2']; gate = np.clip(wh * 1.3, 0, 1); XW[:, a] = np.maximum(w1, 0) * gate; XW[:, b] = w2 * gate; XW[:, ih] -= XW[:, a] + XW[:, b]
            g1 = m & (r > .86) & (r < 1.02); g2 = m & (r > .48) & (r < .62); XJ[a] = P[g1].mean(0) if g1.any() else wr; XJ[b] = P[g2].mean(0) if g2.any() else XJ[a]; A[a] = A[b] = A[ih]
        XW[:, ih] = np.maximum(XW[:, ih], 0)
    for s in 'LR':   # 腿：原始姿勢方向 → 垂直；腳掌朝前
        iu, il, ift, it = BI[s + 'UpLeg'], BI[s + 'Leg'], BI[s + 'Foot'], BI[s + 'Toe']; dn = np.array([0, -1.0, 0]); A[iu] = qbetween(dn, fr(J[il] - J[iu])); A[il] = qbetween(dn, fr(J[ift] - J[il]))
        d = J[it] - J[ift]; A[ift] = A[it] = qaxis([0, 1.0, 0], np.arctan2(d[0], d[2]))
    XW /= XW.sum(1, keepdims=True)
    # 每頂點只留 4 個影響
    o = np.argsort(-XW, 1)[:, :4]; w = np.take_along_axis(XW, o, 1); w /= w.sum(1, keepdims=True); c['jn4'], c['wt4'] = o.astype(np.uint8), w
    off = np.zeros((len(XB), 3))
    for k, p in enumerate(XP): off[k] = XJ[k] if p < 0 else qrot(qinv(A[p]), XJ[k] - XJ[p])
    c['off'] = off; c['A'] = A; return c
if __name__ == '__main__':
    for n in sys.argv[1:]:
        c = finish(build(n, False)); print(n, 'H', round(c['pos'][:, 1].max(), 3), {b: np.round(c['off'][XI[b]], 3).tolist() for b in ('LArm', 'LForeArm', 'LHand', 'LIndex1', 'LIndex2', 'LThumb1', 'LThumb2', 'LUpLeg', 'LLeg', 'LFoot', 'LToe')})
