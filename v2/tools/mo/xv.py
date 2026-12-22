import pickle, sys, cv2; from events import *; from viz import strip
ALL = {e['name']: e for e in pickle.load(open('/tmp/all.pkl', 'rb'))}
def withball(e):
    o = e['c']; P = fkD(o.D, o.hips); n = len(o.D); b = np.full((n, 3), np.nan); H = {s: palm(o, s, P) + qrot(o.D[:, BI[s + 'Hand']], np.broadcast_to([0, -.12, 0], (n, 3))) for s in 'LR'}; ev = [(int(round(r)), a, int(round(k)), h) for r, a, k, h in e['ev']]; cur = 0; hand = ev[0][1]
    for r, a, k, h in ev:
        b[cur:min(r, n)] = H[a][cur:min(r, n)]
        for f in range(max(r, 0), min(k, n)):
            u = (f - r) / max(1, k - r); q = H[a][min(r, n - 1)] * (1 - u) + H[h][min(k, n - 1)] * u; ub = .5; y0, y1 = H[a][min(r, n - 1)][1], H[h][min(k, n - 1)][1]; q[1] = .12 + (y0 - .12) * (1 - u / ub) if u < ub else .12 + (y1 - .12) * ((u - ub) / (1 - ub)); b[f] = q
        cur = k; hand = h
    b[cur:] = H[hand][cur:]; o.ball = b; return o
rows = []
for a in sys.argv[2:]:
    n, x, y, s = a.split(':'); o = withball(ALL[n]); fr = range(int(x), min(int(y), len(o.D)), int(s)); 
    for v in ('front', 'side'): g = strip(o, fr, view=v, scale=95, w=118, h=215, cols=14); cv2.putText(g, n + ' ' + v, (4, 210), 0, .4, (0, 0, 200), 1, cv2.LINE_AA); rows.append(g)
w = max(r.shape[1] for r in rows); cv2.imwrite(sys.argv[1], np.vstack([np.pad(r, ((0, 4), (0, w - r.shape[1]), (0, 0)), constant_values=255) for r in rows]))
