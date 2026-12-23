# Meshy 生成動作的數字摘要：起跳、最高點、手多高、兩手距離、移動多遠
from t2m import *; from events import palm
import sys
for k in sys.argv[1:]:
    c, cal = load_t2(k); o = clean(c, cal); P = fkD(o.D, o.hips); pl, pr = palm(o, 'L', P), palm(o, 'R', P); n = len(o.D); fps = 30; hy = o.hips[:, 1]; ap = int(hy.argmax()); air = ~(o.K[:, 0].astype(bool) | o.K[:, 1].astype(bool)); r = [(x, y) for x, y in runs(air) if y - x >= 4]; pp = np.linalg.norm(pl - pr, axis=1)
    j = max(r, key=lambda q: q[1] - q[0]) if r else (0, 0); head = P[:, BI['Head'], 1]
    print(f"{k:8} {n/fps:.1f}s 骨盆 {hy.min():.2f}~{hy.max():.2f}（第{ap}格） 騰空 {j[0]}-{j[1]}（{(j[1]-j[0])/fps:.2f}s） 右手最高 {pr[:,1].max():.2f}@{int(pr[:,1].argmax())} 左手最高 {pl[:,1].max():.2f}@{int(pl[:,1].argmax())} 頭最高 {head.max():.2f} 兩掌距離 起跳前中位 {np.median(pp[max(0,j[0]-20):max(1,j[0])]):.2f} 最小 {pp.min():.2f} 位移 {np.linalg.norm(o.hips[-1,[0,2]]-o.hips[0,[0,2]]):.1f}m 起跳前速度 {np.linalg.norm(o.hips[max(0,j[0]-1),[0,2]]-o.hips[max(0,j[0]-9),[0,2]])/8*fps:.1f}m/s")
