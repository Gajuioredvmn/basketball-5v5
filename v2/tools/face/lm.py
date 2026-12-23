# 臉部特徵點 → 物件座標（公尺，原始姿勢） ../../ext/face/bin/python lm.py
import mediapipe as mp, numpy as np, json, glob, os
from PIL import Image, ImageDraw
M = json.load(open('cap/meta.json')); fm = mp.solutions.face_mesh.FaceMesh(static_image_mode=True, refine_landmarks=True, max_num_faces=1, min_detection_confidence=.2)
IX = dict(  # MediaPipe 編號
 eLi=362, eLo=263, eLt=386, eLb=374, eRi=133, eRo=33, eRt=159, eRb=145, irL=473, irR=468, irLe=474, irRe=469,
 mL=291, mR=61, ut=0, ui=13, li=14, lb=17, uL=269, uR=39, lL=405, lR=181, mLi=308, mRi=78, uLi=311, uRi=81, lLi=402, lRi=178,
 bLi=285, bLm=334, bLo=300, bLi2=336, bLo2=276, bRi=55, bRm=105, bRo=70, nose=1, nb=168, nL=358, nR=129, chin=152, chk=425, chkR=205, jawL=397, jawR=172, fhead=10, sideL=454, sideR=234)
out = json.load(open('lm.json')) if os.path.exists('lm.json') else {}; tiles = []   # 這次沒拍到的人沿用舊資料
for f in sorted(glob.glob('cap/*.png')):
    n = os.path.basename(f)[:-4]
    if n not in M: continue
    im = Image.open(f); a = np.array(im); r = fm.process(a); m = M[n]; N = a.shape[0]; Q = np.load(f'cap/{n}.npy')
    if not r.multi_face_landmarks: print('沒偵測到', n); continue
    L = np.array([[p.x * N, p.y * N] for p in r.multi_face_landmarks[0].landmark]); d = {}
    dr = ImageDraw.Draw(im)
    for k, i in IX.items():
        x, y = L[i]; px, py = int(np.clip(round(x), 0, N - 1)), int(np.clip(round(y), 0, N - 1)); q = Q[py, px]; X, Y = (x / N * 2 - 1) * m['R'], m['hy'] + (1 - y / N * 2) * m['R']; d[k] = [round(float(X), 5), round(float(Y), 5), round(float(q[2]), 5)]
        dr.ellipse([x - 2, y - 2, x + 2, y + 2], fill=(0, 255, 0) if k[0] in 'eb' else (255, 0, 0))
    # 眼皮顏色：眼睛跟眉毛中間；臉頰顏色
    def col(x, y, r=4): px, py = int(x), int(y); return np.median(a[py - r:py + r + 1, px - r:px + r + 1].reshape(-1, 3), 0)
    lid = np.mean([col(*(L[386] * .62 + L[334] * .38)), col(*(L[159] * .62 + L[105] * .38))], 0); ck = np.mean([col(*L[425], 8), col(*L[205], 8)], 0)
    d['lid'] = [int(v) for v in lid]; d['cheek'] = [int(v) for v in ck]; d['k'] = m['k']; out[n] = d; tiles.append((n, im.crop((180, 200, 590, 610))))
json.dump(out, open('lm.json', 'w')); W = 7; s = 330; g = Image.new('RGB', (W * s, ((len(tiles) + W - 1) // W) * s))
for i, (n, t) in enumerate(tiles): g.paste(t.resize((s, s)), ((i % W) * s, (i // W) * s))
g.save('/tmp/lm.jpg', quality=90); print(len(out)); print({k: v for k, v in out['p1'].items()})
