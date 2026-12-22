# 每個運球片段的「出手／接球」事件（60fps 幀）：[(出手幀, 出手的手, 接球幀, 接球的手), ...]
from drib import *
SUBCLIPS = {'102': ['102_%02d' % i for i in range(1, 34)], '06': ['06_01','06_02','06_03','06_13'], '127': ['127_03','127_17','127_18','127_19'], '128': ['128_05','128_07','128_08'], '143': ['143_32','143_02','143_03','143_29'], '141': ['141_25','141_20','141_03','141_34'], '124': ['124_03','124_04','124_05','124_06','124_11'], '16': ['16_15','16_33','16_34','16_57'], '35': ['35_01','35_02','35_28'], '104': ['104_02','104_55','104_56','104_57'], '09': ['09_12'], '86': ['86_14'], '118': ['118_01', '118_05', '118_10'], '49': ['49_02', '49_04'], '13': ['13_39', '13_40'], '15': ['15_01', '15_12'], '38': ['38_01', '38_03'], '69': ['69_01', '69_34'], '26': ['26_01'], '27': ['27_01'], '29': ['29_02'], '32': ['32_01'], '28': ['28_01'], '30': ['30_01'], '31': ['31_01'], '40': ['40_12'], '41': ['41_10'], '82': ['82_08', '82_11'], '56': ['56_01']}
def cal_of(n):
    s = n.split('_')[0]
    if s in SUBC: return SUBC[s]
    L = [x for x in SUBCLIPS.get(s, [n]) if glob.glob(f'{EXT}/cmu/data/**/{x}.bvh', recursive=True)]; return subject_cal(s, [cmu(x) for x in (L or [n])])
E102 = {'102_01': 'R49 R61 R85 R99 R119', '102_02': 'R7 R19 R46 R60', '102_03': 'R23 R33 R57 R67', '102_04': 'L29 L43 L71 L79', '102_05': 'R15 R36', '102_06': 'R13 R26 R53', '102_07': 'R5 R17 R48', '102_08': 'R13 L27 L52',
 '102_11': 'R22 L40 L61 L73', '102_12': 'R31 L44 L71 L79', '102_13': 'L7 R17 R25 R36 R64', '102_14': 'R33 L45 L76 L87', '102_15': 'L44 R57 R87', '102_16': 'R22 R31 R38 L50 L81 L92', '102_17': 'L32 L41 L56 R64 R73 R81', '102_18': 'R46 R59 R88 R100', '102_19': 'L49 L62 L91 L102', '102_20': 'R228 R239 R266 R284', '102_21': 'L191 L203 L231 L243',
 '102_30': 'R27 R37 R59 R69 R91', '102_31': 'R4 R14 R38 R49 R77 R88 R108', '102_32': 'R49 R58 R91 R101 R129 R144', '102_33': 'R53 R64 R88 R98'}
def parse(s, n):
    ev = [(int(x[1:]), x[0]) for x in s.split()]; out = []
    for i in range(0, len(ev), 2): r = ev[i]; c = ev[i + 1] if i + 1 < len(ev) else (n + 8, r[1]); out.append((r[0], r[1], c[0], c[1]))
    return out
def auto(o, hand, prom=.10): return [(int(r), hand, int(k), hand) for r, k, _ in dribbles(o, hand, prom)[0] if k > r + 4]
def dp(o, lo=24, hi=62, prom=.06):  # 自由式運球：找出「球在哪隻手」最合理的順序
    P = fkD(o.D, o.hips); H = {s: gf(palm(o, s, P)[:, 1], 1.0) for s in 'LR'}; from_ = []
    from scipy.signal import find_peaks
    pk = []
    for s in 'LR':
        i, d = find_peaks(H[s], prominence=prom); pk += [(int(a), s, float(p)) for a, p in zip(i, d['prominences'])]
    pk.sort(); n = len(pk); best = [0] * n; pv = [-1] * n
    for j in range(n):
        best[j] = pk[j][2]
        for i in range(j):
            d = pk[j][0] - pk[i][0]
            if d < lo or d > hi: continue
            v = best[i] + min(pk[j][2], .4) - .0008 * abs(d - 42)
            if v > best[j]: best[j] = v; pv[j] = i
    j = max(range(n), key=lambda k: best[k]); seq = []
    while j >= 0: seq.append(pk[j]); j = pv[j]
    seq = seq[::-1]; out = []
    for (t0, a, _), (t1, b, _) in zip(seq, seq[1:]):
        ya = H[a][t0:t1 + 1]; m = t0 + int(ya[:max(6, int((t1 - t0) * .72))].argmin()); td = H[a][m] + .22 * (H[a][t0] - H[a][m]); rel = next((f for f in range(m, t0, -1) if H[a][f] >= td), t0 + 2)
        yb = H[b][rel + 6:t1 + 1]; m2 = rel + 6 + int(yb.argmin()) if len(yb) else rel + 8; tu = H[b][m2] + .23 * (H[b][t1] - H[b][m2]); cat = next((f for f in range(m2, t1 + 1) if H[b][f] >= tu), t1 - 2); out.append((rel, a, max(cat, rel + 9), b))
    return seq, out
def sm_events(c):  # SkillMimic：直接用錄到的接觸資料，手＝離球最近的那隻
    ix = c.J; K = c.contact > .5; r = runs(K); out = []; near = lambda f: min('LR', key=lambda s: np.linalg.norm(ix[s + '_Wrist'][f] - c.ball[f]))
    for (a, b), (d, e) in zip(r, r[1:]): out.append((b - 1, near(b - 1), d, near(d)))
    return out
if __name__ == '__main__':
    o = clean(cmu('06_13'), cal_of('06_13'), fps=60); seq, ev = dp(o); print(len(seq), [(a, s, round(p, 2)) for a, s, p in seq]); print([(r, a, k, b, round((k - r) / 60, 2)) for r, a, k, b in ev])
    for pat in ('013_018pickle_run_3', '013_018pickle_run2_3', 'pick2run_3', 'lrun_1', 'pick2rrun_2', '040_018pickle_rturnover_30', 'llegturn_35', '044_006pickle_lleg_2', '045_017pickle_lleg_008', 'pick2back_7'):
        c = load_sm(glob.glob(f'{EXT}/sm/**/*{pat}.pt', recursive=True)[0]); print(pat, len(c.D), sm_events(c))
