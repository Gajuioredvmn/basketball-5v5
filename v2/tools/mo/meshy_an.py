# Meshy 動作庫（GLB 動畫）→ 共用骨架
import json, struct, sys; sys.path.insert(0, '/home/claude/work/chars')
from clean import *; import mo
AN = EXT + '/meshywork/anim/'; RIG = {}
def glb(path):
    b = open(path, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl]); bi = b[20 + jl + 8:]
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); nc = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4, MAT4=16)[a['type']]; t = {5126: np.float32, 5123: np.uint16, 5121: np.uint8, 5125: np.uint32, 5122: np.int16}[a['componentType']]; return np.frombuffer(bi, t, a['count'] * nc, o).reshape(a['count'], nc).astype(float)
    return j, acc
def rigA(rig):   # 角色原始姿勢（A 字）相對 T 字姿勢的旋轉
    if rig in RIG: return RIG[rig]
    import char; c = char.build(rig, False); A = c['A'][:22].copy(); J = c['J']
    for s, sg in (('L', 1), ('R', -1)):
        ifo, ih = BI[s + 'ForeArm'], BI[s + 'Hand']; ax = J[ih] - J[ifo]; ax /= np.linalg.norm(ax); q = qaxis(ax, np.array(c['twist'][s] * sg)); A[ih] = qmul(q, A[ih])
        for u, l in (('UpLeg', 'Leg'), ('Leg', 'Foot')): A[BI[s + u]] = qbetween(np.array([0, -1.0, 0]), J[BI[s + l]] - J[BI[s + u]])
        t = J[BI[s + 'Toe']] - J[BI[s + 'Foot']]; A[BI[s + 'Foot']] = A[BI[s + 'Toe']] = qaxis([0, 1, 0], np.array(np.arctan2(t[0], t[2])))
    RIG[rig] = (A, J, char.MESHY); return RIG[rig]
def load_my(k, rig, fps=60):
    f = AN + k + '.npz'
    if not os.path.exists(f):
        j, acc = glb(AN + k + '.glb'); nd = j['nodes']; par = [-1] * len(nd)
        for i, n in enumerate(nd):
            for c in n.get('children', []): par[c] = i
        an = j['animations'][0]; ch = {}
        for c in an['channels']: s = an['samplers'][c['sampler']]; ch[(c['target']['node'], c['target']['path'])] = (acc(s['input'])[:, 0], acc(s['output']))
        T = max(t[-1] for t, _ in ch.values()); n = int(round(T * 30)) + 1; tt = np.arange(n) / 30.0; loc = lambda i, p, d: np.stack([np.interp(tt, ch[(i, p)][0], ch[(i, p)][1][:, q]) for q in range(len(d))], 1) if (i, p) in ch else np.tile(np.array(nd[i].get(p, d), float), (n, 1))
        def rot(i):
            if (i, 'rotation') not in ch: return np.tile(np.array(nd[i].get('rotation', [0, 0, 0, 1]), float), (n, 1))
            t, q = ch[(i, 'rotation')]; q = qcont(q); x = np.clip(np.searchsorted(t, tt, 'right') - 1, 0, len(t) - 1); y = np.minimum(x + 1, len(t) - 1); u = np.where(t[y] > t[x], (tt - t[x]) / np.maximum(t[y] - t[x], 1e-9), 0)[:, None]; return qslerp(q[x], q[y], np.clip(u, 0, 1))
        G, P, S = {}, {}, {}
        def glo(i):
            if i in G: return
            t, r, s = loc(i, 'translation', [0, 0, 0]), rot(i), loc(i, 'scale', [1, 1, 1])
            if par[i] < 0: G[i], P[i], S[i] = r, t, s
            else: p = par[i]; glo(p); G[i] = qmul(G[p], r); P[i] = P[p] + qrot(G[p], t * S[p]); S[i] = S[p] * s
        sk = j['skins'][0]; IBM = acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1); names = [nd[x]['name'] for x in sk['joints']]; RB = []
        for q, i in enumerate(sk['joints']): glo(i); M = np.linalg.inv(IBM[q])[:3, :3]; M = M / np.linalg.norm(M, axis=0); RB.append(m2q(M))
        np.savez_compressed(f, names=names, G=np.stack([G[i] for i in sk['joints']], 1), P=np.stack([P[i] for i in sk['joints']], 1), RB=np.array(RB)); os.remove(AN + k + '.glb')
    z = np.load(f); ix = {n: i for i, n in enumerate(z['names'])}; A, J, MP = rigA(rig); G, P, RB = z['G'], z['P'], z['RB']; D = np.stack([qcont(qmul(qmul(G[:, ix[MP[b]]], qinv(RB[ix[MP[b]]])[None]), A[q][None])) for q, b in enumerate(BONES)], 1)
    seg = lambda x, y: np.linalg.norm(J[BI[x]] - J[BI[y]]); s = mo.LEG / (seg('LUpLeg', 'LLeg') + seg('LLeg', 'LFoot')); D = np.stack([resample(D[:, q], 30, fps, True) for q in range(22)], 1); P = resample(P, 30, fps) * s
    c = Clip(k, fps, D, P[:, ix['Hips']], src='my'); c.J = {n: P[:, i] for n, i in ix.items()}; cal = {x: (J[BI[x + 'Foot']][1] * s, J[BI[x + 'Toe']][1] * s, 0.0, 0.0) for x in 'LR'}; return c, cal
def m2q(M):
    t = np.trace(M)
    if t > 0: s = np.sqrt(t + 1) * 2; return np.array([(M[2, 1] - M[1, 2]) / s, (M[0, 2] - M[2, 0]) / s, (M[1, 0] - M[0, 1]) / s, s / 4])
    i = int(np.argmax(np.diag(M))); j, k = (i + 1) % 3, (i + 2) % 3; s = np.sqrt(M[i, i] - M[j, j] - M[k, k] + 1) * 2; q = np.zeros(4); q[i] = s / 4; q[j] = (M[j, i] + M[i, j]) / s; q[k] = (M[k, i] + M[i, k]) / s; q[3] = (M[k, j] - M[j, k]) / s; return q
if __name__ == '__main__':
    for f in sorted(glob.glob(AN + '*.glb') + glob.glob(AN + '*.npz')):
        k = os.path.basename(f)[:-4]; c, cal = load_my(k, 'ch1' if k[:2] == 'dn' or k in ('jazz', 'sway') else 'p3'); o = clean(c, cal); print(k, len(c.D) / 60, 'hip', c.hips[:, 1].min().round(2), c.hips[:, 1].max().round(2), 'toe', min(c.J['LeftToeBase'][:, 1].min(), c.J['RightToeBase'][:, 1].min()).round(3), 'move', np.ptp(c.hips[:, 0]).round(2), np.ptp(c.hips[:, 2]).round(2), 'slide', [round(float(x), 2) for x in slide(o)])
