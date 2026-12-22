# Meshy 文字生成的動作（BVH／FBX）→ 共用骨架
from clean import *; import fbx, mo
T2 = EXT + '/t2m/'
SOMA = dict(Hips='Hips', Spine='Spine1', Chest='Spine2', UpperChest='Chest', Neck='Neck1', Head='Head', LShoulder='LeftShoulder', LArm='LeftArm', LForeArm='LeftForeArm', LHand='LeftHand', RShoulder='RightShoulder', RArm='RightArm', RForeArm='RightForeArm', RHand='RightHand', LUpLeg='LeftLeg', LLeg='LeftShin', LFoot='LeftFoot', LToe='LeftToeBase', RUpLeg='RightLeg', RLeg='RightShin', RFoot='RightFoot', RToe='RightToeBase')
SMPL = dict(Hips='Pelvis', Spine='Spine1', Chest='Spine2', UpperChest='Spine3', Neck='Neck', Head='Head', LShoulder='L_Collar', LArm='L_Shoulder', LForeArm='L_Elbow', LHand='L_Wrist', RShoulder='R_Collar', RArm='R_Shoulder', RForeArm='R_Elbow', RHand='R_Wrist', LUpLeg='L_Hip', LLeg='L_Knee', LFoot='L_Ankle', LToe='L_Foot', RUpLeg='R_Hip', RLeg='R_Knee', RFoot='R_Ankle', RToe='R_Foot')
def raw(k):
    f = T2 + k
    if os.path.exists(f + '.npz'): z = np.load(f + '.npz'); return list(z['names']), z['par'], z['off'], z['rot'], z['pos'], float(z['fps']), str(z['kind'])
    if os.path.exists(f + '.bvh'):
        b = read_bvh(f + '.bvh'); nm, par, off, rot, pos, fps, kind = b['names'], np.array(b['parent']), b['off'].astype(float), b['rot'], b['pos'], b['fps'], 'soma'; nm, par, off, rot = nm[1:], par[1:] - 1, off[1:], rot[:, 1:]; par[0] = -1   # 去掉 Root
    else:
        M, pr, an, R = fbx.load(f + '.fbx'); ids = [i for i, m in M.items() if m['type'] == 'LimbNode']; ix = {i: q for q, i in enumerate(ids)}; nm = [M[i]['name'] for i in ids]; par = np.array([ix.get(pr.get(i), -1) for i in ids]); off = np.array([M[i]['p'].get('Lcl Translation', [0, 0, 0])[:3] for i in ids], float); n = len(an[ids[0]]['Lcl Rotation']['c']['X'][0]); rot = np.zeros((n, len(ids), 4)); rot[..., 3] = 1
        for q, i in enumerate(ids):
            C = an[i]['Lcl Rotation']['c']; e = np.radians(np.stack([C[a][1] if a in C else np.zeros(n) for a in 'XYZ'], 1)); rot[:, q] = qmul(qmul(qaxis([0, 0, 1], e[:, 2]), qaxis([0, 1, 0], e[:, 1])), qaxis([1, 0, 0], e[:, 0]))
        C = an[ids[0]]['Lcl Translation']['c']; pos = np.stack([C[a][1] for a in 'XYZ'], 1); fps, kind = 30.0, 'smpl'
    keep = [q for q, x in enumerate(nm) if not re.search('Jaw|Eye|End$', x)]; rm = {q: i for i, q in enumerate(keep)}; nm = [nm[q] for q in keep]; par = np.array([rm.get(par[q], -1) if par[q] >= 0 else -1 for q in keep]); off, rot = off[keep], rot[:, keep]
    np.savez_compressed(f + '.npz', names=nm, par=par, off=off.astype('f4'), rot=rot.astype('f4'), pos=pos.astype('f4'), fps=fps, kind=kind); return nm, par, off, rot, pos, fps, kind
FING = ('Index', 'Middle', 'Ring', 'Pinky')
def load_t2(k, fps=60):
    nm, par, off, rot, pos, f0, kind = raw(k); rot = qnorm(rot.astype(float)); off = off.astype(float).copy(); off[0] = 0; n = len(rot); ix = {x: i for i, x in enumerate(nm)}; MP = SOMA if kind == 'soma' else SMPL
    G, P = fk(rot, pos.astype(float), par, off); I = np.zeros((1, len(nm), 4)); I[..., 3] = 1; _, R0 = fk(I, np.zeros((1, 3)), par, off); R0 = R0[0]; D = np.zeros((n, len(BONES), 4))
    for q, bn in enumerate(BONES):
        j = ix[MP[bn]]; A = np.array([0, 0, 0, 1.0])
        if bn in CANON:
            c = CHILD.get(bn); mid = ('LeftHandMiddle1' if bn[0] == 'L' else 'RightHandMiddle1') if kind == 'soma' else bn[0] + '_Middle1'; d = R0[ix[MP[c]] if c else ix[mid]] - R0[j]; A = qbetween(d, np.array(CANON[bn], float))
        D[:, q] = qmul(G[:, j], qinv(A)[None])
    leg = np.linalg.norm(R0[ix[MP['LUpLeg']]] - R0[ix[MP['LLeg']]]) + np.linalg.norm(R0[ix[MP['LLeg']]] - R0[ix[MP['LFoot']]]); s = LEG / leg; P = P * s
    an, to = MP['LFoot'], MP['LToe']; ra, rt = ((6.2, 1.1) if kind == 'soma' else (8.9, 1.75)); fl = min(np.percentile(P[:, ix[MP[a]], 1], 4) for a in ('LToe', 'RToe')) - rt * s; P[..., 1] -= fl
    D = np.stack([resample(qcont(D[:, q]), f0, fps, True) for q in range(22)], 1); P = resample(P, f0, fps); c = Clip(k, fps, D, P[:, ix[MP['Hips']]], src='my')
    c.J = {y: P[:, ix[MP[x]]] for x, y in dict(LUpLeg='LeftUpLeg', RUpLeg='RightUpLeg', LLeg='LeftLeg', RLeg='RightLeg', LFoot='LeftFoot', RFoot='RightFoot', LToe='LeftToeBase', RToe='RightToeBase', LHand='LeftHand', RHand='RightHand').items()}
    v = R0[ix[MP['LToe']]] - R0[ix[MP['LFoot']]]; cal = {x: (ra * s, rt * s, 0.0, 0.0) for x in 'LR'}; return c, cal
if __name__ == '__main__':
    import sys, cv2; from viz import strip; rows = []
    for a in sys.argv[2:]:
        k, x, y, st = (a.split(':') + ['0', '99999', '15'])[:4] if ':' in a else (a, '0', '99999', '15'); c, cal = load_t2(k); o = clean(c, cal); L = len(c.D); d = o; fr = list(range(int(x), min(int(y), L), int(st))); print(k, round(L / 60, 1), 's hip', c.hips[:, 1].min().round(2), c.hips[:, 1].max().round(2), 'toe min', c.J['LeftToeBase'][:, 1].min().round(3), c.J['RightToeBase'][:, 1].min().round(3), 'cal', [round(z, 3) for z in cal['L']], 'move', np.ptp(c.hips[:, 0]).round(2), np.ptp(c.hips[:, 2]).round(2), 'slide', [round(float(z), 2) for z in slide(o)])
        for v in ('side', 'front'): g = strip(c, fr, view=v, scale=88, w=112, h=200, cols=16); cv2.putText(g, k + ' ' + v, (4, 194), 0, .4, (0, 0, 200), 1, cv2.LINE_AA); rows.append(g)
    w = max(r.shape[1] for r in rows); cv2.imwrite(sys.argv[1], np.vstack([np.pad(r, ((0, 4), (0, w - r.shape[1]), (0, 0)), constant_values=255) for r in rows]))
