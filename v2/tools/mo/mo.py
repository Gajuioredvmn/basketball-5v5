# 動作資料轉換工具：CMU BVH、SkillMimic .pt → 共用骨架（T 字姿勢為零，Y 朝上，面向 +Z）
import numpy as np, re, os, glob, zipfile, pickle, collections
EXT = '/home/claude/ext'
BONES = ['Hips','Spine','Chest','UpperChest','Neck','Head','LShoulder','LArm','LForeArm','LHand','RShoulder','RArm','RForeArm','RHand','LUpLeg','LLeg','LFoot','LToe','RUpLeg','RLeg','RFoot','RToe']
PARENT = [-1,0,1,2,3,4,3,6,7,8,3,10,11,12,0,14,15,16,0,18,19,20]
BI = {b: i for i, b in enumerate(BONES)}
MIRROR = [BI[('R' + b[1:]) if b[0] == 'L' and b[1:] and b[1].isupper() else ('L' + b[1:]) if b[0] == 'R' and b[1].isupper() else b] for b in BONES]
# ---------- 四元數（xyzw） ----------
def qmul(a, b):
    ax, ay, az, aw = np.moveaxis(a, -1, 0); bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([aw*bx+ax*bw+ay*bz-az*by, aw*by-ax*bz+ay*bw+az*bx, aw*bz+ax*by-ay*bx+az*bw, aw*bw-ax*bx-ay*by-az*bz], -1)
def qinv(a): return a * np.array([-1, -1, -1, 1.0])
def qrot(q, v):
    u = q[..., :3]; w = q[..., 3:4]; t = 2 * np.cross(u, v); return v + w * t + np.cross(u, t)
def qnorm(q): return q / np.linalg.norm(q, axis=-1, keepdims=True)
def qaxis(axis, ang):
    axis = np.asarray(axis, float); ang = np.asarray(ang, float)[..., None]; return np.concatenate([axis * np.sin(ang / 2), np.cos(ang / 2)], -1)
def qexp(v):
    a = np.linalg.norm(v, axis=-1, keepdims=True); s = np.where(a < 1e-8, 0.5, np.sin(a / 2) / np.maximum(a, 1e-12)); return np.concatenate([v * s, np.cos(a / 2)], -1)
def qlog(q):
    q = np.where(q[..., 3:4] < 0, -q, q); s = np.linalg.norm(q[..., :3], axis=-1, keepdims=True); a = 2 * np.arctan2(s, q[..., 3:4]); return np.where(s < 1e-9, 2 * q[..., :3], q[..., :3] / np.maximum(s, 1e-12) * a)
def qbetween(a, b):
    a = a / np.linalg.norm(a, axis=-1, keepdims=True); b = b / np.linalg.norm(b, axis=-1, keepdims=True)
    return qnorm(np.concatenate([np.cross(a, b), 1 + np.sum(a * b, -1, keepdims=True)], -1))
def qcont(q):  # 沿時間連續（避免正負號跳）
    q = q.copy()
    for i in range(1, len(q)): s = np.sum(q[i] * q[i-1], -1, keepdims=True) < 0; q[i] = np.where(s, -q[i], q[i])
    return q
def qslerp(a, b, t):
    d = np.sum(a * b, -1, keepdims=True); b = np.where(d < 0, -b, b); return qnorm(a * (1 - t) + b * t)
# ---------- BVH ----------
def read_bvh(path):
    L = open(path).read().split('\n'); names, par, off, ch, stack = [], [], [], [], []; i = 0; ends = {}
    while True:
        s = L[i].split(); i += 1
        if not s: continue
        if s[0] in ('ROOT', 'JOINT'): names.append(s[1]); par.append(stack[-1] if stack else -1); cur = len(names) - 1; off.append(None); ch.append([]); isend = False
        elif s[0] == 'End': isend = True
        elif s[0] == '{': stack.append(cur if not isend else -2)
        elif s[0] == '}': stack.pop(); isend = False
        elif s[0] == 'OFFSET':
            o = [float(x) for x in s[1:4]]
            if isend: ends[stack[-2]] = o
            else: off[cur] = o
        elif s[0] == 'CHANNELS': ch[cur] = s[2:]
        elif s[0] == 'MOTION': break
    n = int(L[i].split()[1]); dt = float(L[i+1].split()[2]); i += 2
    D = np.array([np.fromstring(x, sep=' ') for x in L[i:i+n] if x.strip()])
    nf = len(D); k = 0; rot = np.zeros((nf, len(names), 4)); rot[..., 3] = 1; pos = np.zeros((nf, 3))
    AX = {'X': [1,0,0], 'Y': [0,1,0], 'Z': [0,0,1]}
    for j, c in enumerate(ch):
        q = np.zeros((nf, 4)); q[:, 3] = 1
        for a in c:
            v = D[:, k]; k += 1
            if a.endswith('position'): pos[:, 'XYZ'.index(a[0])] = v
            else: q = qmul(q, qaxis(AX[a[0]], np.radians(v)))
        rot[:, j] = q
    return dict(names=names, parent=par, off=np.array(off), ends=ends, rot=rot, pos=pos, fps=1 / dt)
def fk(rot, pos, parent, off):
    n, J = rot.shape[:2]; G = np.zeros_like(rot); P = np.zeros((n, J, 3))
    for j in range(J):
        p = parent[j]
        if p < 0: G[:, j] = rot[:, j]; P[:, j] = pos
        else: G[:, j] = qmul(G[:, p], rot[:, j]); P[:, j] = P[:, p] + qrot(G[:, p], np.broadcast_to(off[j], (n, 3)))
    return G, P
# ---------- 轉成共用骨架 ----------
CANON = {'LArm':[1,0,0],'LForeArm':[1,0,0],'LHand':[1,0,0],'RArm':[-1,0,0],'RForeArm':[-1,0,0],'RHand':[-1,0,0],'LUpLeg':[0,-1,0],'LLeg':[0,-1,0],'RUpLeg':[0,-1,0],'RLeg':[0,-1,0]}
CMU_MAP = dict(Hips='Hips', Spine='LowerBack', Chest='Spine', UpperChest='Spine1', Neck='Neck1', Head='Head', LShoulder='LeftShoulder', LArm='LeftArm', LForeArm='LeftForeArm', LHand='LeftHand', RShoulder='RightShoulder', RArm='RightArm', RForeArm='RightForeArm', RHand='RightHand', LUpLeg='LeftUpLeg', LLeg='LeftLeg', LFoot='LeftFoot', LToe='LeftToeBase', RUpLeg='RightUpLeg', RLeg='RightLeg', RFoot='RightFoot', RToe='RightToeBase')
SM_MAP = dict(Hips='Pelvis', Spine='Torso', Chest='Spine', UpperChest='Chest', Neck='Neck', Head='Head', LShoulder='L_Thorax', LArm='L_Shoulder', LForeArm='L_Elbow', LHand='L_Wrist', RShoulder='R_Thorax', RArm='R_Shoulder', RForeArm='R_Elbow', RHand='R_Wrist', LUpLeg='L_Hip', LLeg='L_Knee', LFoot='L_Ankle', LToe='L_Toe', RUpLeg='R_Hip', RLeg='R_Knee', RFoot='R_Ankle', RToe='R_Toe')
CHILD = {'LArm':'LForeArm','LForeArm':'LHand','RArm':'RForeArm','RForeArm':'RHand','LUpLeg':'LLeg','LLeg':'LFoot','RUpLeg':'RLeg','RLeg':'RFoot'}
LEG = 0.90   # 共用骨架的腿長（大腿＋小腿，公尺）
class Clip:
    def __init__(s, name, fps, D, hips, ball=None, contact=None, src=None, fingers=None): s.name, s.fps, s.D, s.hips, s.ball, s.contact, s.src, s.fingers = name, fps, D, hips, ball, contact, src, fingers   # D: 各骨頭「相對 T 字姿勢」的世界旋轉
def resample(x, f0, f1, quat=False):
    n = len(x); m = int(np.floor((n - 1) * f1 / f0 + 1e-6)) + 1; t = np.arange(m) * f0 / f1; i = np.minimum(t.astype(int), n - 1); j = np.minimum(i + 1, n - 1); u = (t - i).reshape((-1,) + (1,) * (x.ndim - 1))
    return qslerp(x[i], x[j], u) if quat else x[i] * (1 - u) + x[j] * u
def load_cmu(path, fps=60):
    b = read_bvh(path); G, P = fk(b['rot'], b['pos'], b['parent'], b['off']); ix = {n: i for i, n in enumerate(b['names'])}
    if os.path.basename(path)[:4] in ('141_', '143_'): b['fps'] = 60.0   # 這兩位演員原始是 60fps（檔頭寫錯；用跳躍重力與步頻驗證過）
    D = np.zeros((len(G), len(BONES), 4))
    for k, bn in enumerate(BONES):
        j = ix[CMU_MAP[bn]]; A = np.array([0, 0, 0, 1.0])
        if bn in CANON:
            c = CHILD.get(bn); d = (P[0, ix[CMU_MAP[c]]] - P[0, j]) if c else (P[0, ix['LeftHandIndex1' if bn[0] == 'L' else 'RightHandIndex1']] - P[0, j])
            A = qbetween(d, np.array(CANON[bn], float))
        elif bn in ('LFoot', 'RFoot'):   # 腳掌：第 0 幀的腳尖方向（水平分量）轉到正前方
            d = P[0, ix[CMU_MAP[bn[0] + 'Toe']]] - P[0, j]; A = qaxis([0, 1, 0], -np.arctan2(d[0], d[2])) 
        elif bn in ('LToe', 'RToe'):
            d = P[0, j] - P[0, ix[CMU_MAP[bn[0] + 'Foot']]]; A = qaxis([0, 1, 0], -np.arctan2(d[0], d[2]))
        ref = qmul(A, G[0, j]); D[:, k] = qmul(G[:, j], qinv(ref)[None])
    leg = np.linalg.norm(P[0, ix['LeftUpLeg']] - P[0, ix['LeftLeg']]) + np.linalg.norm(P[0, ix['LeftLeg']] - P[0, ix['LeftFoot']])
    s = LEG / leg; hips = P[:, ix['Hips']] * s; D, hips = D[1:], hips[1:]   # 第 0 幀是 T 字姿勢，丟掉
    J = {n: P[1:, ix[n]] * s for n in ix}
    f0 = round(b['fps']); D = np.stack([resample(qcont(D[:, k]), f0, fps, True) for k in range(D.shape[1])], 1); hips = resample(hips, f0, fps)
    c = Clip(os.path.basename(path)[:-4], fps, D, hips, src='cmu'); c.J = {n: resample(v, f0, fps) for n, v in J.items()}; return c
def load_pt(path):
    z = zipfile.ZipFile(path); prefix = z.namelist()[0].split('/')[0]
    class U(pickle.Unpickler):
        def find_class(self, mod, name):
            if name == '_rebuild_tensor_v2':
                def rb(storage, off, size, stride, *a): return np.lib.stride_tricks.as_strided(np.frombuffer(storage, dtype=np.float32)[off:], shape=size, strides=[x * 4 for x in stride]).copy()
                return rb
            if mod == 'torch' and name.endswith('Storage'): return name
            if mod == 'collections' and name == 'OrderedDict': return collections.OrderedDict
            return super().find_class(mod, name)
        def persistent_load(self, pid): return z.read(f'{prefix}/data/{pid[2]}')
    return U(z.open(f'{prefix}/data.pkl')).load()
def sm_skel():
    import xml.etree.ElementTree as ET
    root = ET.parse(EXT + '/sm/skillmimic/data/assets/mjcf/mocap_humanoid.xml').getroot().find('worldbody'); names, par, off = [], [], []
    def rec(e, p):
        for b in e.findall('body'): names.append(b.get('name')); par.append(p); off.append([float(x) for x in b.get('pos').split()]); rec(b, len(names) - 1)
    rec(root, -1); return names, par, np.array(off)
SMN, SMP, SMO = sm_skel()
QZY = qaxis([1, 0, 0], np.array(-np.pi / 2))   # Z 朝上 → Y 朝上
def load_sm(path, fps=60):
    a = load_pt(path).astype(float); n = len(a); rot = np.zeros((n, len(SMN), 4)); rot[:, 0] = qexp(a[:, 3:6]); rot[:, 1:] = qexp(a[:, 9:165].reshape(n, 52, 3))
    off = SMO.copy(); off[0] = 0; G, P = fk(rot, a[:, :3], SMP, off); BP = a[:, 165:324].reshape(n, 53, 3); ix = {k: i for i, k in enumerate(SMN)}
    D = np.zeros((n, len(BONES), 4))
    for k, bn in enumerate(BONES):
        j = ix[SM_MAP[bn]]; A = np.array([0, 0, 0, 1.0])
        if bn in CANON:
            c = CHILD.get(bn); o = SMO[ix[SM_MAP[c]]] if c else SMO[ix[('L' if bn[0] == 'L' else 'R') + '_Middle1']]
            A = qbetween(o, np.array(CANON[bn], float))
        D[:, k] = qmul(qmul(QZY, G[:, j]), qinv(A)[None])
    seg = lambda x, y: np.linalg.norm(BP[:, ix[x]] - BP[:, ix[y]], axis=1).mean()
    leg = seg('L_Hip', 'L_Knee') + seg('L_Knee', 'L_Ankle'); sc = LEG / leg
    c = Clip(os.path.basename(path)[:-3], fps, np.stack([qcont(D[:, k]) for k in range(D.shape[1])], 1), qrot(np.broadcast_to(QZY, (n, 4)), a[:, :3]) * sc, ball=qrot(np.broadcast_to(QZY, (n, 4)), a[:, 324:327]) * sc, contact=np.round(a[:, 336]), src='sm')
    c.J = {k: qrot(np.broadcast_to(QZY, (n, 4)), BP[:, ix[k]]) * sc for k in ix}; return c
# ---------- 共用骨架的關節位移（T 字姿勢，取自第一位球員 183cm） ----------
OFF = np.array([[0,0,0],[0,.125,0],[0,.125,0],[0,.129,0],[0,.088,0],[0,.075,0],
 [.038,.037,0],[.152,0,-.018],[.270,0,0],[.274,0,0],[-.038,.037,0],[-.152,0,-.018],[-.270,0,0],[-.274,0,0],
 [.099,-.100,0],[0,-.407,0],[0,-.376,0],[0,-.106,.118],[-.099,-.100,0],[0,-.407,0],[0,-.376,0],[0,-.106,.118]], float)
LEG = .783
END = {'Head': [0,.25,.02], 'LHand': [.17,0,0], 'RHand': [-.17,0,0], 'LToe': [0,0,.075], 'RToe': [0,0,.075]}
def locals_(D):
    L = D.copy()
    for k, p in enumerate(PARENT):
        if p >= 0: L[:, k] = qmul(qinv(D[:, p]), D[:, k])
    return L
def fkD(D, hips, off=OFF):
    n = len(D); P = np.zeros((n, len(BONES), 3))
    for k, p in enumerate(PARENT): P[:, k] = hips if p < 0 else P[:, p] + qrot(D[:, p], np.broadcast_to(off[k], (n, 3)))
    return P
def ends(D, P, off=END): return {k: P[:, BI[k]] + qrot(D[:, BI[k]], np.broadcast_to(np.array(v, float), (len(D), 3))) for k, v in off.items()}
def heading(D):  # 角色面向（骨盆＋胸口的平均水平方向）
    f = qrot(D[:, 0], np.broadcast_to([0, 0, 1.0], (len(D), 3))) + qrot(D[:, 3], np.broadcast_to([0, 0, 1.0], (len(D), 3))); return np.arctan2(f[:, 0], f[:, 2])
# ---------- JLPM22/MotionMatching（MIT）：專為動作匹配錄的走跑資料 ----------
JL = EXT + '/probe/jl/com.jlpm.motionmatching/Samples~/Examples/Animations/BVH/'
JL_MAP = dict(Hips='Hips', Spine='Chest', Chest='Chest2', UpperChest='Chest4', Neck='Neck', Head='Head', LShoulder='LeftCollar', LArm='LeftShoulder', LForeArm='LeftElbow', LHand='LeftWrist', RShoulder='RightCollar', RArm='RightShoulder', RForeArm='RightElbow', RHand='RightWrist', LUpLeg='LeftHip', LLeg='LeftKnee', LFoot='LeftAnkle', LToe='LeftToe', RUpLeg='RightHip', RLeg='RightKnee', RFoot='RightAnkle', RToe='RightToe')
def load_jl(path=None, fps=60):
    b = read_bvh(path or JL + 'jl_motionMatching_hd.txt'); G, P = fk(b['rot'], b['pos'], b['parent'], b['off']); ix = {n: i for i, n in enumerate(b['names'])}
    D = np.stack([qcont(G[:, ix[JL_MAP[k]]]) for k in BONES], 1); leg = np.linalg.norm(b['off'][ix['LeftKnee']]) + np.linalg.norm(b['off'][ix['LeftAnkle']]); s = LEG / leg
    c = Clip('jl', 60, D, P[:, ix['Hips']] * s, src='jl'); c.J = {n: P[:, i] * s for n, i in ix.items()}; c.b = b; return c
