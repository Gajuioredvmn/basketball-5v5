# 從手的高度推算運球事件（出手／接球），左右手都算
import sys; from clean import *; from plot import plot
PALM = {'L': np.array([.085, -.02, .01]), 'R': np.array([-.085, -.02, .01])}
def palm(c, s, P=None):
    P = fkD(c.D, c.hips) if P is None else P; k = BI[s + 'Hand']; return P[:, k] + qrot(c.D[:, k], np.broadcast_to(PALM[s], (len(c.D), 3)))
def extrema(y, w=4, prom=.10):
    ex = []; n = len(y)
    from scipy.signal import find_peaks
    hi, _ = find_peaks(y, prominence=prom); lo, _ = find_peaks(-y, prominence=prom); return sorted([(i, 1) for i in hi] + [(i, -1) for i in lo])
def dribbles(c, s, prom=.10, fdn=.21, fup=.23):
    y = palm(c, s)[:, 1]; ys = gf(y, 1.0); ex = extrema(ys, prom=prom); ev = []
    for a in range(len(ex)):
        i, k = ex[a]
        if k != -1: continue
        pr = [e for e in ex[:a] if e[1] == 1]; nx = [e for e in ex[a+1:] if e[1] == 1]; h0 = ys[pr[-1][0]] if pr else ys[:i+1].max(); h1 = ys[nx[0][0]] if nx else ys[i:].max(); i0 = pr[-1][0] if pr else int(ys[:i+1].argmax()); i1 = nx[0][0] if nx else i + int(ys[i:].argmax())
        td = ys[i] + fdn * (h0 - ys[i]); tu = ys[i] + fup * (h1 - ys[i]); rel = next((f for f in range(i, i0 - 1, -1) if ys[f] >= td), i0); cat = next((f for f in range(i, i1 + 1) if ys[f] >= tu), i1); ev.append((rel, cat, i))
    return ev, ys
if __name__ == '__main__':
    import cv2; ims = []
    for n in sys.argv[1].split(','):
        c = cmu(n); o = clean(c, subject_cal(n.split('_')[0], [cmu(x) for x in {'102': ['102_%02d' % i for i in range(1, 34)], '06': ['06_01', '06_02', '06_03', '06_13'], '86': ['86_14']}[n.split('_')[0]]]), fps=60); marks = []; cur = []
        for s, col in (('L', (200, 90, 0)), ('R', (0, 0, 210))):
            ev, ys = dribbles(o, s); cur.append((ys, col)); marks += [(r, tuple(int(v * .5 + 120) for v in col)) for r, _, _ in ev] + [(k, col) for _, k, _ in ev]; print(n, s, [(int(r), int(k), round((k - r) / 60, 2), round(float(ys[i]), 2)) for r, k, i in ev][:14])
        ims.append(plot(cur, w=1500, h=170, lo=0, hi=1.8, marks=marks, title=n + ' L blue R red  light=release dark=catch'))
    cv2.imwrite(sys.argv[2], np.vstack(ims))
