# 掃描投籃／上籃／傳球／籃板等片段的關鍵時間點（60fps）
from events import *
def info(c, cal):
    o = clean(c, cal, fps=60, minc=6); K = o.K; h = o.hips[:, 1]; air = ~(K[:, 0] | K[:, 1]); fl = [(int(a), int(b)) for a, b in runs(air & (h > np.median(h) - .02)) if b - a > 8]; pk = int(h.argmax()); hd = np.unwrap(heading(o.D)); d = dict(n=len(h), peak=pk, hmax=round(float(h.max()), 2), h0=round(float(np.median(h[:20])), 2), flights=fl)
    if c.contact is not None:
        r = [(int(a), int(b)) for a, b in runs(c.contact > .5)]; d['hold'] = r
        if r and r[-1][1] < len(h) - 6:
            e = r[-1][1]; v = (c.ball[min(e + 6, len(h) - 1)] - c.ball[e]) * 60 / 6; az = np.arctan2(v[0], v[2]); d['rel'] = e; d['relAz'] = int(np.degrees(np.arctan2(np.sin(az - hd[e]), np.cos(az - hd[e])))); d['v'] = v.round(1).tolist(); d['ballrel'] = c.ball[e].round(2).tolist()
    d['yaw'] = [int(np.degrees(hd[i] - hd[0])) for i in np.linspace(0, len(h) - 1, 7).astype(int)]; d['disp'] = [round(float(np.linalg.norm(o.hips[i, [0, 2]] - o.hips[0, [0, 2]])), 2) for i in np.linspace(0, len(h) - 1, 7).astype(int)]; return o, d
if __name__ == '__main__':
    g = lambda p: sorted(glob.glob(f'{EXT}/sm*/**/*{p}.pt', recursive=True))[0]; r = subject_cal('sm', [load_sm(f) for f in sorted(glob.glob(f'{EXT}/sm/**/*catch_0*.pt', recursive=True))[:6]], 'sm')
    for p in ['014pickle_shot_001', '014pickle_shot_003', '014pickle_shot_005', '022pickle_shot_6', '009_006pickle_dribble2shot', '011pickle_shot_003', '011pickle_shot_005', '011pickle_shot_007', '011pickle_shot_008', '011pickle_shot_010', '011pickle_shot_012', 'layup_001_001', 'layup_013_008', 'layup_007_019', '023pickle_layup_7', '016pickle_pass_001', '016pickle_chestpass', '016pickle_pass_014', '016pickle_pass_016']:
        o, d = info(load_sm(g(p)), r); print(p, d)
    for n in ['124_03', '124_04', '124_05', '124_06', '124_11', '06_14', '06_15', '16_03', '16_04', '118_05', '118_20', '49_04', '49_05', '127_21', '127_22', '102_20', '102_21']:
        o, d = info(cmu(n), cal_of(n)); print(n, d)
