import sys; from mo import *
idx = {}
for l in open(EXT + '/cmu/cmu-mocap-index-text.txt', errors='ignore'):
    m = re.match(r'^(\d+_\d+)\s+(.*)', l.strip())
    if m: idx[m[1]] = m[2]
def stat(path):
    c = load_cmu(path); v = np.diff(c.hips[:, [0, 2]], axis=0) * c.fps; k = 9; ker = np.ones(k) / k
    vs = np.stack([np.convolve(v[:, i], ker, 'same') for i in (0, 1)], 1); sp = np.linalg.norm(vs, axis=1)
    hd = heading(c.D)[:-1]; mv = np.arctan2(vs[:, 0], vs[:, 1]); d = np.degrees(np.abs(np.arctan2(np.sin(mv - hd), np.cos(mv - hd)))); m = sp > .6
    return len(c.D) / c.fps, sp.mean(), sp.max(), (d[m].mean() if m.any() else 0), c.hips[:, 1].min(), c.hips[:, 1].max()
for s in [int(x) for x in sys.argv[1:]]:
    for f in sorted(glob.glob(f'{EXT}/cmu/data/{s:03d}/*.bvh')):
        n = os.path.basename(f)[:-4]; d, a, b, r, h0, h1 = stat(f); print(f'{n} {d:5.1f}s v̄={a:.1f} max={b:.1f} 側向角={r:3.0f}° hip {h0:.2f}~{h1:.2f} {idx.get(n, "")}')
