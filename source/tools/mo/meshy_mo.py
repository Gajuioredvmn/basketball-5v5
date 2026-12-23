# Meshy 文字生成的動作（swift＝BVH、prime＝FBX）→ 共用骨架的 Clip
import sys; sys.path.insert(0, '/home/claude/work/mo')
from mo import *
MS_MAP = dict(Hips='Hips', Spine='Spine1', Chest='Spine2', UpperChest='Chest', Neck='Neck1', Head='Head', LShoulder='LeftShoulder', LArm='LeftArm', LForeArm='LeftForeArm', LHand='LeftHand', RShoulder='RightShoulder', RArm='RightArm', RForeArm='RightForeArm', RHand='RightHand', LUpLeg='LeftLeg', LLeg='LeftShin', LFoot='LeftFoot', LToe='LeftToeBase', RUpLeg='RightLeg', RLeg='RightShin', RFoot='RightFoot', RToe='RightToeBase')
def read_bvh2(path):   # 每個關節都可以有自己的位移通道（有的話取代 OFFSET）
    L = open(path).read().split('\n'); names, par, off, ch, stack = [], [], [], [], []; i = 0
    while True:
        s = L[i].split(); i += 1
        if not s: continue
        if s[0] in ('ROOT', 'JOINT'): names.append(s[1]); par.append(stack[-1] if stack else -1); cur = len(names) - 1; off.append(None); ch.append([]); isend = False
        elif s[0] == 'End': isend = True
        elif s[0] == '{': stack.append(cur if not isend else -2)
        elif s[0] == '}': stack.pop(); isend = False
        elif s[0] == 'OFFSET' and not isend: off[cur] = [float(x) for x in s[1:4]]
        elif s[0] == 'CHANNELS': ch[cur] = s[2:]
        elif s[0] == 'MOTION': break
    n = int(L[i].split()[1]); dt = float(L[i + 1].split()[2]); i += 2; D = np.array([np.fromstring(x, sep=' ') for x in L[i:i + n] if x.strip()]); nf = len(D); k = 0; J = len(names)
    rot = np.zeros((nf, J, 4)); rot[..., 3] = 1; tr = np.broadcast_to(np.array(off, float), (nf, J, 3)).copy(); AX = {'X': [1, 0, 0], 'Y': [0, 1, 0], 'Z': [0, 0, 1]}
    for j, c in enumerate(ch):
        q = np.zeros((nf, 4)); q[:, 3] = 1
        for a in c:
            v = D[:, k]; k += 1
            if a.endswith('position'): tr[:, j, 'XYZ'.index(a[0])] = v
            else: q = qmul(q, qaxis(AX[a[0]], np.radians(v)))
        rot[:, j] = q
    G = np.zeros_like(rot); P = np.zeros((nf, J, 3))
    for j in range(J):
        p = par[j]
        if p < 0: G[:, j] = rot[:, j]; P[:, j] = tr[:, j]
        else: G[:, j] = qmul(G[:, p], rot[:, j]); P[:, j] = P[:, p] + qrot(G[:, p], tr[:, j])
    return dict(names=names, parent=par, off=np.array(off, float), G=G, P=P, fps=1 / dt)
def to_clip(name, names, G, P, off, fps, fps_out=30):
    ix = {n: i for i, n in enumerate(names)}; D = np.stack([qcont(G[:, ix[MS_MAP[k]]]) for k in BONES], 1); leg = np.linalg.norm(off[ix['LeftShin']]) + np.linalg.norm(off[ix['LeftFoot']]); s = LEG / leg; hips = P[:, ix['Hips']] * s
    if round(fps) != fps_out: D = np.stack([resample(D[:, k], round(fps), fps_out, True) for k in range(D.shape[1])], 1); hips = resample(hips, round(fps), fps_out)
    c = Clip(name, fps_out, D, hips, src='meshy'); c.J = {n: P[:, i] * s for n, i in ix.items()}; P2 = fkD(D, hips)
    K = np.zeros((len(D), 2)); 
    for j, sd in enumerate('LR'):
        t = P2[:, BI[sd + 'Toe']]; v = np.r_[0, np.linalg.norm(np.diff(t[:, [0, 2]], axis=0), axis=1) * fps_out]; K[:, j] = (t[:, 1] < t[:, 1].min() + .05) & (v < 1.2)
    c.K = K; return c
def load_bvh(path, name=None): b = read_bvh2(path); return to_clip(name or os.path.basename(os.path.dirname(path)), b['names'], b['G'], b['P'], b['off'], b['fps'])
SMPL_MAP = dict(Hips='Pelvis', Spine='Spine1', Chest='Spine2', UpperChest='Spine3', Neck='Neck', Head='Head', LShoulder='L_Collar', LArm='L_Shoulder', LForeArm='L_Elbow', LHand='L_Wrist', RShoulder='R_Collar', RArm='R_Shoulder', RForeArm='R_Elbow', RHand='R_Wrist', LUpLeg='L_Hip', LLeg='L_Knee', LFoot='L_Ankle', LToe='L_Foot', RUpLeg='R_Hip', RLeg='R_Knee', RFoot='R_Ankle', RToe='R_Foot')
def _mq(T): R = np.array([[T.c0.x, T.c1.x, T.c2.x], [T.c0.y, T.c1.y, T.c2.y], [T.c0.z, T.c1.z, T.c2.z]]); R = R / np.linalg.norm(R, axis=0, keepdims=True); return mat_q(R), np.array([T.c3.x, T.c3.y, T.c3.z])
def load_fbx(path, name=None, fps=30):   # prime：SMPL-H 骨架
    import ufbx
    s = ufbx.load_file(path); st = s.anim_stacks[0]; t0, t1 = st.time_begin, st.time_end; n = int(round((t1 - t0) * fps)) + 1; want = list(SMPL_MAP.values()) + ['L_Middle1', 'R_Middle1']; nodes = {x.name: x for x in s.nodes if x.name in want and x.bone is not None or x.name in ('Pelvis',)}; names = [w for w in want if w in nodes]; ix = {w: i for i, w in enumerate(names)}
    G0 = np.zeros((len(names), 4)); P0 = np.zeros((len(names), 3))
    for w in names: G0[ix[w]], P0[ix[w]] = _mq(nodes[w].node_to_world)
    G = np.zeros((n, len(names), 4)); P = np.zeros((n, len(names), 3))
    for f in range(n):
        e = s.evaluate(st.anim, t0 + f / fps)
        for w in names: G[f, ix[w]], P[f, ix[w]] = _mq(e.nodes[nodes[w].typed_id].node_to_world)
    D = np.zeros((n, len(BONES), 4))
    for k, bn in enumerate(BONES):
        j = ix[SMPL_MAP[bn]]; A = np.array([0, 0, 0, 1.0])
        if bn in CANON: c = CHILD.get(bn); d = (P0[ix[SMPL_MAP[c]]] - P0[j]) if c else (P0[ix[('L' if bn[0] == 'L' else 'R') + '_Middle1']] - P0[j]); A = qbetween(d, np.array(CANON[bn], float))
        elif bn in ('LFoot', 'RFoot', 'LToe', 'RToe'): d = P0[ix[SMPL_MAP[bn[0] + 'Toe']]] - P0[ix[SMPL_MAP[bn[0] + 'Foot']]]; A = qaxis([0, 1, 0], -np.arctan2(d[0], d[2]))
        ref = qmul(A, G0[j]); D[:, k] = qcont(qmul(G[:, j], qinv(ref)[None]))
    leg = np.linalg.norm(P0[ix['L_Knee']] - P0[ix['L_Hip']]) + np.linalg.norm(P0[ix['L_Ankle']] - P0[ix['L_Knee']]); sc = LEG / leg; hips = P[:, ix['Pelvis']] * sc
    c = Clip(name or os.path.basename(os.path.dirname(path)), fps, D, hips, src='meshy'); P2 = fkD(D, hips); K = np.zeros((n, 2))
    for j, sd in enumerate('LR'): t = P2[:, BI[sd + 'Toe']]; v = np.r_[0, np.linalg.norm(np.diff(t[:, [0, 2]], axis=0), axis=1) * fps]; K[:, j] = (t[:, 1] < t[:, 1].min() + .05) & (v < 1.2)
    c.K = K; c.rest = (names, P0 * sc); return c
def mat_q(R):
    t = np.trace(R)
    if t > 0: s = np.sqrt(t + 1) * 2; return np.array([(R[2, 1] - R[1, 2]) / s, (R[0, 2] - R[2, 0]) / s, (R[1, 0] - R[0, 1]) / s, s / 4])
    i = int(np.argmax(np.diag(R))); j, k = (i + 1) % 3, (i + 2) % 3; s = np.sqrt(R[i, i] - R[j, j] - R[k, k] + 1) * 2; q = np.zeros(4); q[i] = s / 4; q[j] = (R[j, i] + R[i, j]) / s; q[k] = (R[k, i] + R[i, k]) / s; q[3] = (R[k, j] - R[j, k]) / s; return q
if __name__ == '__main__':
    import stick
    out = sys.argv[1]; L = []
    for a in sys.argv[2:]:
        q = a.split(':'); c = (load_fbx if q[0].endswith('.fbx') else load_bvh)(q[0]); P = fkD(c.D, c.hips); n = len(c.D); print(q[0], n, '格', '骨盆高', c.hips[:, 1].min().round(2), c.hips[:, 1].max().round(2), '位移', (c.hips[-1] - c.hips[0]).round(2), '右手最高', P[:, BI['RHand'], 1].max().round(2), '在第', int(P[:, BI['RHand'], 1].argmax()), '左手最高', P[:, BI['LHand'], 1].max().round(2), '腳最低', P[:, BI['LToe'], 1].min().round(2), P[:, BI['RToe'], 1].min().round(2))
        e = dict(name=c.name, c=c, info={'off': n // 2}); d = int(q[1]) if len(q) > 1 else 4
        for v in ('side', 'front'): L.append(stick.draw(e, 0, n, d, v))
    stick.sheet(L, out)
